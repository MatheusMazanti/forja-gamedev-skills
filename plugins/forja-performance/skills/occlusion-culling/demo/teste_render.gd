extends SceneTree
# mede: chamadas
## Um prédio na frente de 100 caixas e uma placa ao lado dele. Conta quantos objetos são desenhados com e sem o oclusor.
## O ajuste de projeto que liga a técnica está em override.cfg.

var esperou := 0  # quadros até a contagem mudar

func objetos(quadros: int, para_abaixo_de := 0) -> int:
	var n := 0
	for i in quadros:
		await RenderingServer.frame_post_draw
		n = RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_OBJECTS_IN_FRAME)
		if n < para_abaixo_de:
			esperou = i + 1
			break
	return n

func bloco(tamanho: Vector3, onde: Vector3) -> MeshInstance3D:
	var no := MeshInstance3D.new()
	no.mesh = BoxMesh.new()
	no.mesh.size = tamanho
	no.position = onde
	root.add_child(no)
	return no

func _initialize() -> void:
	var camera := Camera3D.new()
	camera.position = Vector3(0, 0, 12)
	root.add_child(camera)
	var predio := bloco(Vector3(8, 13, 8), Vector3.ZERO)
	for i in 100:
		bloco(Vector3.ONE * 0.3, Vector3((i % 10) * 0.5 - 2.25, (i / 10) * 0.5 - 2.25, -10))
	bloco(Vector3(1, 1, 0.2), Vector3(12.5, 0, -10))  # a placa aparece ao lado do prédio
	var sem: int = await objetos(4)

	# trecho: oclusor
	var oclusor := OccluderInstance3D.new()
	var caixa := BoxOccluder3D.new()
	caixa.size = Vector3(7, 12, 7)  # um pouco menor que o prédio
	oclusor.occluder = caixa
	predio.add_child(oclusor)
	# fim: oclusor
	var com: int = await objetos(90, 50)  # a engine prepara o oclusor em segundo plano; leva alguns quadros
	var demora := esperou

	caixa.size = Vector3(14, 12, 7)  # maior que o prédio: tapa a placa, que o jogador deveria ver
	var grande: int = await objetos(90, 2)

	var falhas: Array[String] = []
	if grande != 1:
		falhas.append("oclusor maior que o prédio some com a placa visível (%d objetos)" % grande)
	if sem != 102:
		falhas.append("sem oclusor, os 102 objetos são desenhados (%d)" % sem)
	if com != 2:
		falhas.append("o oclusor esconde só o que está atrás do prédio (%d objetos)" % com)
	print("%d objetos sem oclusor, %d com ele, %d quadros para começar a valer; com oclusor de 14 m, %d" % [sem, com, demora, grande])
	print("OK" if falhas.is_empty() else "FALHOU: " + "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)
