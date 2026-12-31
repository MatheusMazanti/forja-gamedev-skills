extends SceneTree
# mede: chamadas, pixels
## Conta o que deixa de ser desenhado: lote único contra células, caixa manual em malha deformada e distância máxima.

const CELULA := 25.0
var falhas: Array[String] = []

func exigir(ok: bool, caso: String, medido: String) -> void:
	if not ok:
		falhas.append("%s (%s)" % [caso, medido])

func ler(tipo: RenderingServer.RenderingInfo) -> int:
	for i in 3:
		await RenderingServer.frame_post_draw  # a contagem é do quadro anterior
	return RenderingServer.get_rendering_info(tipo)

func triangulos() -> int:
	return await ler(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME)

# trecho: celulas
func criar_lote(malha: Mesh, pontos: Array) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = malha
	mm.instance_count = pontos.size()
	for i in pontos.size():
		mm.set_instance_transform(i, Transform3D(Basis(), pontos[i]))
	var no := MultiMeshInstance3D.new()
	no.multimesh = mm
	return no

func dividir_em_celulas(malha: Mesh, pontos: Array) -> Array[MultiMeshInstance3D]:
	var celulas := {}
	for p: Vector3 in pontos:
		celulas.get_or_add(Vector2i(floori(p.x / CELULA), floori(p.z / CELULA)), []).append(p)
	var lotes: Array[MultiMeshInstance3D] = []
	for lista: Array in celulas.values():
		lotes.append(criar_lote(malha, lista))  # cada célula ganha a própria caixa, e o culling pode descartá-la
	return lotes
# fim: celulas

func _initialize() -> void:
	var camera := Camera3D.new()
	camera.position = Vector3(0, 2, 0)
	root.add_child(camera)
	var acaso := RandomNumberGenerator.new()
	acaso.seed = 7
	var pontos := []
	for i in 2000:
		pontos.append(Vector3(acaso.randf_range(-150, 150), 0, acaso.randf_range(-150, 150)))
	var pedra := BoxMesh.new()

	var unico := criar_lote(pedra, pontos)
	root.add_child(unico)
	var antes: int = await triangulos()
	var foto_antes := root.get_texture().get_image()
	unico.free()
	var pedras := 0
	for lote in dividir_em_celulas(pedra, pontos):
		root.add_child(lote)
		pedras += lote.multimesh.instance_count
	var depois: int = await triangulos()
	var mudou := 0
	var foto_depois := root.get_texture().get_image()
	for y in foto_antes.get_height():
		for x in foto_antes.get_width():
			if foto_antes.get_pixel(x, y) != foto_depois.get_pixel(x, y):
				mudou += 1
	exigir(mudou == 0 and pedras == 2000, "nenhuma pedra some ao dividir em células", "%d pedras, %d pixels diferentes" % [pedras, mudou])
	exigir(antes == 2000 * 12, "o lote único é desenhado inteiro", "%d triângulos" % antes)
	exigir(depois > 0 and depois < antes * 0.5, "dividir em células corta os triângulos fora da tela", "%d de %d" % [depois, antes])
	camera.rotation.x = PI / 2
	var ceu: int = await triangulos()
	exigir(ceu < antes * 0.05, "olhando para o céu, quase nada é desenhado", "%d triângulos" % ceu)

	# Bandeira cujo mastro está fora da tela, à esquerda; o shader a empurra 12 m para dentro dela.
	for filho in root.get_children():
		if filho is MultiMeshInstance3D:
			filho.free()
	camera.rotation.x = 0
	var bandeira := MeshInstance3D.new()
	bandeira.mesh = BoxMesh.new()
	bandeira.position = Vector3(-14, 2, -8)
	bandeira.material_override = ShaderMaterial.new()
	bandeira.material_override.shader = Shader.new()
	bandeira.material_override.shader.code = "shader_type spatial; void vertex() { VERTEX.x += 12.0; }"
	root.add_child(bandeira)
	var sem_caixa: int = await triangulos()
	bandeira.extra_cull_margin = 12.0
	var com_margem: int = await triangulos()
	exigir(com_margem == 12, "extra_cull_margin também traz de volta a malha deformada", "%d triângulos" % com_margem)
	bandeira.extra_cull_margin = 0.0
	# trecho: caixa
	bandeira.custom_aabb = AABB(Vector3(-0.5, -0.5, -0.5), Vector3(13, 1, 1))  # a forma original mais 12 m em X
	# fim: caixa
	var com_caixa: int = await triangulos()
	exigir(sem_caixa == 0 and com_caixa == 12, "custom_aabb traz de volta a malha deformada no shader", "%d e %d triângulos" % [sem_caixa, com_caixa])

	bandeira.free()
	var no := MeshInstance3D.new()
	no.mesh = BoxMesh.new()
	root.add_child(no)
	# trecho: distancia
	no.visibility_range_end = 120.0          # distância máxima
	no.visibility_range_end_margin = 10.0    # some a 130 m e volta a 110 m, sem piscar na fronteira
	# fim: distancia
	var visto := ""
	for z in [100, 125, 135, 125, 105]:
		no.position = Vector3(0, 2, -z)
		visto += "1" if await triangulos() > 0 else "0"
	exigir(visto == "11001", "a distância máxima esconde a 130 m e devolve a 110 m", visto)

	print("lote único %d triângulos, células %d, com %d pedras e %d pixels diferentes, céu %d; bandeira %d e %d; distância %s" % [antes, depois, pedras, mudou, ceu, sem_caixa, com_caixa, visto])
	print("OK" if falhas.is_empty() else "FALHOU: " + "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)
