// trecho: chao
shader_type spatial;
uniform vec3 cor : source_color = vec3(0.47, 0.47, 0.48);
uniform float variacao = 0.35; // ±35% de brilho
varying vec3 mundo;

float hash12(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float ruido(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
	float s = 0.0;
	float a = 0.5;
	mat2 giro = mat2(vec2(0.8, 0.6), vec2(-0.6, 0.8));
	for (int i = 0; i < 5; i++) {
		s += a * ruido(p);
		p = giro * p * 2.03 + 17.0;
		a *= 0.5;
	}
	return s;
}

void vertex() {
	mundo = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; // metros de mundo: a escala não depende de UV nem do tamanho da peça
}

void fragment() {
	vec2 p = mundo.xz;
	float mancha = fbm(p / 5.0) - 0.48;         // 5 m
	float remendo = fbm(p / 0.7 + 40.0) - 0.48; // 70 cm
	float grao = ruido(p / 0.02) - 0.5;         // 2 cm
	grao *= 1.0 - smoothstep(0.3, 1.0, max(fwidth(p.x), fwidth(p.y)) / 0.02); // apaga o grão menor que um pixel
	float brilho = 1.0 + variacao * clamp(2.8 * mancha + 1.6 * remendo + 0.8 * grao, -1.0, 1.0);
	ALBEDO = cor * (OUTPUT_IS_SRGB ? pow(brilho, 1.0 / 2.2) : brilho); // no Compatibility o shader recebe e devolve cor em sRGB
	ROUGHNESS = 0.9;
}
// fim: chao
