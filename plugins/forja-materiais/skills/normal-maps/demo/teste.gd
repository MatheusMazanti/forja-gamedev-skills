extends SceneTree
# Gera o normal map da skill e mede, na inclinação gravada nos pixels, a profundidade que ele representa.

func _altura_e_normal(textura: NoiseTexture2D) -> Array[Image]:
	var so_altura := textura.duplicate() as NoiseTexture2D
	so_altura.as_normal_map = false
	await so_altura.changed
	return [so_altura.get_image(), textura.get_image()]

func _initialize() -> void:
	var material := StandardMaterial3D.new()
	var ruido := FastNoiseLite.new()
	ruido.frequency = 0.03
	var profundidade := 0.005      # 5 mm do fundo ao topo
	var metros := 2.0              # tamanho de uma repetição
	var textura := NoiseTexture2D.new()
	textura.width = 512
	textura.height = 512
	textura.noise = ruido
	textura.seamless = true
	textura.as_normal_map = true   # o Godot converte a altura em normal
	textura.bump_strength = profundidade * textura.width / metros
	material.normal_enabled = true # sem esta linha o mapa é ignorado em silêncio
	material.normal_texture = textura
	material.normal_scale = 1.0
	await textura.changed
	var imagens := await _altura_e_normal(textura)
	var soma := 0.0
	var peso := 0.0
	for y in range(0, 512, 4):
		for x in 511:
			var sobe := (imagens[0].get_pixel(x + 1, y).r - imagens[0].get_pixel(x, y).r) / (metros / 512.0)
			var c := imagens[1].get_pixel(x, y)
			var inclinacao := -(c.r * 255.0 - 127.0) / (c.b * 255.0 - 127.0)
			soma += inclinacao * sobe
			peso += sobe * sobe
	var mm := 1000.0 * soma / peso
	var ok := absf(mm - 1000.0 * profundidade) < 0.5
	print("OK" if ok else "FALHOU: profundidade do relevo no Godot, %.1f mm no lugar de 5" % mm)
	quit(0 if ok else 1)
