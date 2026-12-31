extends SceneTree
# mede: pixels
# A textura de ruído é gerada em outra thread. Lê os pixels de uma recém-criada e de uma que já estava pronta.

func ler(textura: NoiseTexture2D) -> Image:
	# trecho: ler
	if textura.get_image() == null: # recém-criada: ainda está sendo gerada
		await textura.changed       # se já estava pronta, o sinal não vem de novo, e esperar por ele trava aqui
	var imagem := textura.get_image()
	# fim: ler
	return imagem

func variacao(imagem: Image) -> float:
	var menor := 1.0
	var maior := 0.0
	if imagem != null:
		for i in 64:
			var v := imagem.get_pixel(i, i).r
			menor = minf(menor, v)
			maior = maxf(maior, v)
	return maior - menor

func _initialize() -> void:
	var ruido := FastNoiseLite.new()
	ruido.seed = 7
	var textura := NoiseTexture2D.new()
	textura.width = 64
	textura.height = 64
	textura.seamless = true
	textura.noise = ruido
	var cedo := textura.get_image()
	var nova := variacao(await ler(textura))
	while textura.get_image() == null:
		await process_frame
	var pronta := [-1.0] # se a leitura travar, fica assim
	var ler_a_pronta := func() -> void: pronta[0] = variacao(await ler(textura))
	ler_a_pronta.call()
	for i in 10:
		await process_frame
	print("logo depois de criar: %s; lida do jeito da skill: varia %.2f; de novo, já pronta: %.2f" % [cedo, nova, pronta[0]])
	var falhas: Array[String] = []
	if cedo != null or nova < 0.2:
		falhas.append("a textura só tem pixels depois do sinal changed")
	if pronta[0] < 0.2:
		falhas.append("ler uma textura já pronta não trava")
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
