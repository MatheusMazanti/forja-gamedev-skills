extends SceneTree

func _initialize() -> void:
	var img := Image.create(8, 8, false, Image.FORMAT_RGB8)
	img.fill(Color(0, 0.06, 0))
	var mapa := ImageTexture.create_from_image(img)
	var material := StandardMaterial3D.new()
	material.roughness = 1.0                 # também multiplica a textura
	material.roughness_texture = mapa
	material.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
	var ok := material.roughness_texture == mapa and material.roughness_texture_channel == BaseMaterial3D.TEXTURE_CHANNEL_GREEN
	print("OK" if ok else "FALHOU")
	quit(0 if ok else 1)
