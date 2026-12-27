extends SceneTree

func _tex(c: Color) -> ImageTexture:
	var img := Image.create(4, 4, false, Image.FORMAT_RGB8)
	img.fill(c)
	return ImageTexture.create_from_image(img)

func _initialize() -> void:
	var cor := _tex(Color(0.6, 0.3, 0.2))
	var orm := _tex(Color(1.0, 0.9, 0.0))
	var normal := _tex(Color(0.5, 0.5, 1.0))
	var m := ORMMaterial3D.new()
	m.albedo_texture = cor
	m.orm_texture = orm
	m.normal_enabled = true
	m.normal_texture = normal
	var ok := m.orm_texture == orm and m.normal_enabled
	print("OK" if ok else "FALHOU")
	quit(0 if ok else 1)
