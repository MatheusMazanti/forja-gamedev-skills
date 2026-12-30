// trecho: agua
shader_type spatial;
uniform sampler2D prof : hint_depth_texture, repeat_disable, filter_nearest;
uniform vec3 rasa : source_color = vec3(0.36, 0.78, 0.76);
uniform vec3 funda : source_color = vec3(0.03, 0.22, 0.38);
void fragment() {
	vec3 ndc = vec3(SCREEN_UV * 2.0 - 1.0, texture(prof, SCREEN_UV).r);
	#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	ndc.z = ndc.z * 2.0 - 1.0; // só neste renderizador a profundidade vai de -1 a 1
	#endif
	vec4 fundo = INV_PROJECTION_MATRIX * vec4(ndc, 1.0);
	float agua = max(0.0, VERTEX.z - fundo.z / fundo.w); // metros de água na linha de visão
	float espuma = step(agua, 0.25);                     // margem: água rasa
	ALBEDO = mix(mix(rasa, funda, 1.0 - exp(-agua * 1.1)), vec3(1.0), espuma);
}
// fim: agua
