extends SceneTree
# Sem janela, o Godot não gera código de GPU, mas analisa o shader e acusa nome ou tipo errado.

func _initialize() -> void:
	var sh := Shader.new()
	sh.code = """
shader_type spatial;
uniform float quanto : hint_range(0.0, 1.0) = 0.0;
uniform sampler2D ruido : repeat_enable;
uniform vec3 brasa : source_color = vec3(1.0, 0.4, 0.1);
void fragment() {
	float d = texture(ruido, UV * 2.0).r - quanto;
	ALPHA_SCISSOR_THRESHOLD = 0.5;
	ALPHA = step(0.0, d);
	EMISSION = brasa * 6.0 * smoothstep(0.07, 0.0, d);
}
"""
	var material := ShaderMaterial.new()
	material.shader = sh
	material.set_shader_parameter("quanto", 0.4)
	var ok := sh.get_shader_uniform_list().size() == 3 and sh.get_mode() == Shader.MODE_SPATIAL and is_equal_approx(material.get_shader_parameter("quanto"), 0.4)
	print("OK" if ok else "FALHOU")
	quit(0 if ok else 1)
