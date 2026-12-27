extends SceneTree

func _initialize() -> void:
	var malha := MeshInstance3D.new()
	malha.gi_mode = GeometryInstance3D.GI_MODE_STATIC
	var lampada := OmniLight3D.new()
	lampada.light_bake_mode = Light3D.BAKE_STATIC
	var gi := LightmapGI.new()
	gi.quality = LightmapGI.BAKE_QUALITY_MEDIUM
	gi.bounces = 3
	gi.texel_scale = 1.0
	var ok := gi.bounces == 3 and lampada.light_bake_mode == Light3D.BAKE_STATIC
	print("OK" if ok else "FALHOU")
	malha.free()
	lampada.free()
	gi.free()
	quit(0 if ok else 1)
