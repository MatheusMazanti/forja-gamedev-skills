// trecho: dissolver
shader_type spatial;
uniform float quanto : hint_range(0.0, 1.0) = 0.0;         // 0 inteiro, 1 sumiu
uniform sampler2D ruido : repeat_enable;                   // sem textura aqui, nada some
uniform vec3 cor : source_color = vec3(0.5, 0.35, 0.8);    // ou a textura do personagem
uniform vec3 brasa : source_color = vec3(1.0, 0.4, 0.1);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
const float FORCA = 2.26; // aqui a conta é feita em sRGB: 2,26 brilha o mesmo que 6
#else
const float FORCA = 6.0;
#endif
void fragment() {
	float d = texture(ruido, UV * 2.0).r - mix(-0.07, 1.0, quanto); // começa em -0,07 para o objeto inteiro não ter brasa
	ALBEDO = cor;
	ALPHA = step(0.0, d);
	ALPHA_SCISSOR_THRESHOLD = 0.5;
	EMISSION = brasa * FORCA * (1.0 - smoothstep(0.0, 0.07, d));
}
// fim: dissolver
