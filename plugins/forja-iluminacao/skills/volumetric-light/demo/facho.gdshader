// trecho: facho
shader_type spatial;
render_mode unshaded, blend_add, cull_front, depth_draw_never, shadows_disabled, fog_disabled; // cull_front: só a parede de trás, para a luz não contar em dobro

uniform vec3 cor : source_color = vec3(1.0, 0.88, 0.69);
uniform float forca = 0.6;
uniform float chao = 0.0;  // altura do piso no mundo
uniform float perto = 4.0; // metros da câmera em que o facho chega à força inteira
uniform float comprimento = 14.0;
uniform float abre = 0.21; // tangente da metade da abertura
varying vec3 local;
varying vec3 olho_local;
varying float alto;

void vertex() {
	local = VERTEX; // o CylinderMesh fica em pé, com a boca em cima
	olho_local = (inverse(MODEL_MATRIX) * vec4(CAMERA_POSITION_WORLD, 1.0)).xyz;
	alto = (MODEL_MATRIX * vec4(VERTEX, 1.0)).y;
}

void fragment() {
	vec3 olho = olho_local - local;
	vec3 normal = normalize(vec3(normalize(local.xz), abre).xzy);
	float longe = length(olho);
	float frente = dot(normal, olho / longe);
	float resta = local.y / comprimento + 0.5;
	float luz = frente * frente * resta * resta; // some no contorno e na ponta, sem linha
	luz *= smoothstep(0.0, perto, longe);        // some perto da câmera: sem isto, pisca quando ela atravessa o facho
	luz *= smoothstep(0.0, 0.5, alto - chao);    // some no meio metro acima do piso, em vez de riscar o asfalto
	luz *= forca;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	luz = pow(luz, 1.0 / 2.2); // ali o ALBEDO é em sRGB: sem isto, o facho sai com um sétimo da luz
#endif
	ALBEDO = cor * luz;
}
// fim: facho
