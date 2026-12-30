extends SceneTree
## Conta triângulos do LOD automático e, na troca manual, anda com a câmera sobre a fronteira.

var falhas: Array[String] = []
var camera := Camera3D.new()

func exigir(ok: bool, caso: String, medido: String) -> void:
	if not ok:
		falhas.append("%s (%s)" % [caso, medido])

func triangulos() -> int:
	for i in 3:
		await RenderingServer.frame_post_draw  # a contagem é do quadro anterior
	return RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME)

## Gera os níveis de uma malha feita por código. A importação de cenas 3D faz isto sozinha.
func com_niveis(malha: Mesh) -> ArrayMesh:
	var importada := ImporterMesh.new()
	importada.add_surface(Mesh.PRIMITIVE_TRIANGLES, malha.surface_get_arrays(0))
	importada.generate_lods(60, 25, [])
	return importada.get_mesh()

## HLOD manual: a malha detalhada até `fronteira` metros e a simples depois, com folga contra piscar.
func trocar_em(detalhado: GeometryInstance3D, simples: GeometryInstance3D, fronteira: float, folga: float) -> void:
	detalhado.visibility_range_end = fronteira
	detalhado.visibility_range_end_margin = folga
	simples.visibility_range_begin = fronteira
	simples.visibility_range_begin_margin = folga

## Vai e volta 1 m em torno dos 60 m. Devolve quantas vezes a malha desenhada mudou.
func trocas_na_fronteira() -> int:
	var trocas := 0
	camera.position.z = 50.0
	var antes: int = await triangulos()
	for i in 12:
		camera.position.z = 61.0 if i % 2 == 0 else 59.0
		var agora: int = await triangulos()
		trocas += int(agora != antes)
		antes = agora
	return trocas

func _initialize() -> void:
	root.add_child(camera)

	var rosca := TorusMesh.new()
	rosca.rings = 128
	rosca.ring_segments = 64
	var malha := MeshInstance3D.new()
	malha.mesh = com_niveis(rosca)
	root.add_child(malha)
	camera.position.z = 3.0
	var perto: int = await triangulos()
	camera.position.z = 40.0
	var longe: int = await triangulos()
	exigir(longe < perto * 0.25, "o LOD automático corta triângulos ao se afastar", "%d e %d" % [perto, longe])
	camera.position.z = 10.0
	var padrao: int = await triangulos()
	root.mesh_lod_threshold = 2.0  # em pixels de erro; maior = mais agressivo (padrão 1.0)
	var com_limite: int = await triangulos()
	root.mesh_lod_threshold = 1.0
	malha.lod_bias = 0.5  # por objeto: menor = simplifica antes (padrão 1.0)
	var com_bias: int = await triangulos()
	exigir(com_limite < padrao and com_bias < padrao, "mesh_lod_threshold e lod_bias cortam triângulos", "%d, %d e %d" % [padrao, com_limite, com_bias])
	malha.free()

	var detalhado := MeshInstance3D.new()
	detalhado.mesh = SphereMesh.new()
	root.add_child(detalhado)
	var simples := MeshInstance3D.new()
	simples.mesh = BoxMesh.new()
	root.add_child(simples)
	trocar_em(detalhado, simples, 60.0, 3.0)
	camera.position.z = 50.0
	var antes: int = await triangulos()
	camera.position.z = 70.0
	var depois: int = await triangulos()
	exigir(antes > 1000 and depois == 12, "a troca manual mostra uma malha de cada vez", "%d e %d triângulos" % [antes, depois])
	var com_folga: int = await trocas_na_fronteira()
	trocar_em(detalhado, simples, 60.0, 0.0)
	var sem_folga: int = await trocas_na_fronteira()
	exigir(com_folga == 0, "com folga, balançar na fronteira não faz a malha piscar", "%d trocas" % com_folga)
	exigir(sem_folga == 12, "sem folga, a malha pisca a cada balanço", "%d trocas" % sem_folga)

	print("rosca: %d triângulos a 3 m, %d a 40 m; a 10 m, %d no padrão, %d com limite 2 e %d com bias 0,5; trocas com folga %d, sem folga %d" % [perto, longe, padrao, com_limite, com_bias, com_folga, sem_folga])
	print("OK" if falhas.is_empty() else "FALHOU: " + "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)
