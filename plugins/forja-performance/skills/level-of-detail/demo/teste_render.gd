extends SceneTree
# mede: chamadas, pixels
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

# trecho: niveis
## Gera os níveis de uma malha feita por código. A importação de cenas 3D faz isto sozinha.
func com_niveis(malha: Mesh) -> ArrayMesh:
	var importada := ImporterMesh.new()
	for s in malha.get_surface_count():
		importada.add_surface(Mesh.PRIMITIVE_TRIANGLES, malha.surface_get_arrays(s), [], {}, malha.surface_get_material(s))
	importada.generate_lods(60, 25, [])
	return importada.get_mesh()
# fim: niveis

# trecho: trocar
## HLOD manual: a malha detalhada até `fronteira` metros e a simples depois, com folga contra piscar.
func trocar_em(detalhado: GeometryInstance3D, simples: GeometryInstance3D, fronteira: float, folga: float) -> void:
	detalhado.visibility_range_end = fronteira
	detalhado.visibility_range_end_margin = folga
	simples.visibility_range_begin = fronteira
	simples.visibility_range_begin_margin = folga
# fim: trocar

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
	rosca.material = StandardMaterial3D.new()
	rosca.material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	rosca.material.albedo_color = Color.GREEN
	var malha := MeshInstance3D.new()
	malha.mesh = com_niveis(rosca)
	root.add_child(malha)
	camera.position.z = 3.0
	var perto: int = await triangulos()
	camera.position.z = 40.0
	var longe: int = await triangulos()
	var com_lods := malha.mesh
	malha.mesh = rosca
	var sem_niveis: int = await triangulos()
	exigir(sem_niveis == rosca.get_faces().size() / 3, "malha criada por código não ganha níveis sozinha", "%d triângulos a 40 m" % sem_niveis)
	malha.mesh = com_lods
	camera.position = Vector3(0.75, 0, 3)  # em cima do anel da rosca
	await triangulos()
	var foto := root.get_texture().get_image()
	var cor := foto.get_pixelv(foto.get_size() / 2)
	exigir(cor.g > 0.9 and cor.r < 0.1, "a malha com níveis guarda o material", str(cor))
	camera.position.x = 0.0
	exigir(longe < perto * 0.25, "o LOD automático corta triângulos ao se afastar", "%d e %d" % [perto, longe])
	camera.position.z = 10.0
	var padrao: int = await triangulos()
	# trecho: limite
	root.mesh_lod_threshold = 2.0  # em pixels de erro; maior = mais agressivo (padrão 1.0)
	# fim: limite
	var com_limite: int = await triangulos()
	root.mesh_lod_threshold = 1.0
	# trecho: bias
	malha.lod_bias = 0.5  # por objeto: menor = simplifica antes (padrão 1.0)
	# fim: bias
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
	var so_ele := detalhado.mesh.get_faces().size() / 3
	exigir(antes == so_ele and depois == 12, "a troca manual mostra uma malha de cada vez", "%d triângulos a 50 m, de %d, e %d a 70 m" % [antes, so_ele, depois])
	camera.position.z = 50.0
	await triangulos()
	var caminho := ""
	for z in [62, 64, 58, 56]:
		camera.position.z = z
		caminho += {antes: "D", depois: "s"}.get(await triangulos(), "?")
	exigir(caminho == "DssD", "a malha detalhada some a 63 m e volta a 57 m", caminho)
	var com_folga: int = await trocas_na_fronteira()
	trocar_em(detalhado, simples, 60.0, 0.0)
	var sem_folga: int = await trocas_na_fronteira()
	exigir(com_folga == 0, "com folga, balançar na fronteira não faz a malha piscar", "%d trocas" % com_folga)
	exigir(sem_folga == 12, "sem folga, a malha pisca a cada balanço", "%d trocas" % sem_folga)

	print("rosca: %d triângulos a 3 m, %d a 40 m; a 10 m, %d no padrão, %d com limite 2 e %d com bias 0,5; trocas com folga %d, sem folga %d; a 62, 64, 58 e 56 m: %s" % [perto, longe, padrao, com_limite, com_bias, com_folga, sem_folga, caminho])
	print("OK" if falhas.is_empty() else "FALHOU: " + "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)
