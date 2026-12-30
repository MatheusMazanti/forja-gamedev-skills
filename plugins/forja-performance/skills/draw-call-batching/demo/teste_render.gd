# render: forward_plus, mobile, gl_compatibility
extends SceneTree
# mede: chamadas, pixels
## Conta as chamadas de desenho de 200 malhas iguais, do mesmo material, e do MultiMesh que as substitui.

const N := 200
const AGRUPA_SOZINHO := {"forward_plus": true, "mobile": false, "gl_compatibility": false}
var falhas: Array[String] = []

func exigir(ok: bool, caso: String, medido: String) -> void:
	if not ok:
		falhas.append("%s (%s)" % [caso, medido])

func chamadas() -> int:
	for i in 3:
		await RenderingServer.frame_post_draw  # a contagem é do quadro anterior
	return RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME)

# trecho: agrupar
func agrupar(nos: Array[MeshInstance3D]) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D  # antes de instance_count
	mm.mesh = nos[0].mesh.duplicate()  # a troca de material abaixo não pode chegar aos outros nós que usam esta malha
	for s in mm.mesh.get_surface_count():
		mm.mesh.surface_set_material(s, nos[0].get_active_material(s))  # o MultiMesh não enxerga o material posto no nó
	mm.instance_count = nos.size()
	for i in nos.size():
		mm.set_instance_transform(i, nos[i].global_transform)
		nos[i].queue_free()
	var lote := MultiMeshInstance3D.new()
	lote.multimesh = mm
	return lote
# fim: agrupar

func _initialize() -> void:
	var metodo := RenderingServer.get_current_rendering_method()
	var camera := Camera3D.new()
	camera.position = Vector3(0, 0, 9)
	root.add_child(camera)
	var sol := DirectionalLight3D.new()
	sol.rotation_degrees = Vector3(-40, 30, 0)
	root.add_child(sol)
	var malha := BoxMesh.new()
	malha.size = Vector3.ONE * 0.4
	malha.material = StandardMaterial3D.new()
	var fileira := Node3D.new()
	fileira.position.x = -5.7
	root.add_child(fileira)
	var nos: Array[MeshInstance3D] = []
	for i in N:
		var no := MeshInstance3D.new()
		no.mesh = malha
		no.position = Vector3((i % 20) * 0.6, (i / 20) * 0.6 - 2.7, 0)
		no.rotation.y = i
		fileira.add_child(no)
		nos.append(no)

	var soltas: int = await chamadas()
	var antes := root.get_texture().get_image()
	var esperado := 1 if AGRUPA_SOZINHO[metodo] else N
	exigir(soltas == esperado, "chamadas com 200 malhas iguais", "%s: %d, esperava %d" % [metodo, soltas, esperado])

	for no in nos:
		no.material_override = malha.material.duplicate()
	var duplicados: int = await chamadas()
	exigir(duplicados == N, "material duplicado por nó impede o agrupamento", "%d chamadas" % duplicados)
	for no in nos:
		no.material_override = null

	var lote := agrupar(nos)
	root.add_child(lote)
	var em_lote: int = await chamadas()
	exigir(em_lote == 1, "MultiMesh desenha 200 cópias em uma chamada", "%d chamadas" % em_lote)
	var pior := maior_diferenca(antes, root.get_texture().get_image())
	exigir(pior < 0.02, "a imagem com MultiMesh é a mesma", "diferença máxima de %.3f" % pior)

	# Quase sempre o material fica no nó, e não na malha.
	lote.free()
	var vermelho := StandardMaterial3D.new()
	vermelho.albedo_color = Color.RED
	for onde: String in ["material_override", "surface_material_override/0"]:
		var no := MeshInstance3D.new()
		no.mesh = malha
		no.scale = Vector3.ONE * 5
		no.set(onde, vermelho)
		root.add_child(no)
		await chamadas()
		var solto := root.get_texture().get_image()
		lote = agrupar([no])
		root.add_child(lote)
		await chamadas()
		pior = maior_diferenca(solto, root.get_texture().get_image())
		exigir(pior < 0.02, "o lote mantém o material posto no nó", "%s: diferença máxima de %.3f" % [onde, pior])
		exigir(malha.material != vermelho, "a malha original continua com o material dela", onde)
		lote.free()

	var textura := ImageTexture.create_from_image(Image.create(8, 8, false, Image.FORMAT_RGBA8))
	for i in N:
		var sprite := Sprite2D.new()
		sprite.texture = textura
		sprite.position = Vector2(20 + (i % 20) * 25, 20 + (i / 20) * 25)
		root.add_child(sprite)
	await chamadas()
	var em_2d := RenderingServer.viewport_get_render_info(root.get_viewport_rid(), RenderingServer.VIEWPORT_RENDER_INFO_TYPE_CANVAS, RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME)
	exigir(em_2d == 1, "sprites da mesma textura saem em uma chamada", "%d chamadas" % em_2d)

	print("%s: %d malhas iguais em %d chamadas, %d com material duplicado, %d com MultiMesh, %d sprites em %d" % [metodo, N, soltas, duplicados, em_lote, N, em_2d])
	print("OK" if falhas.is_empty() else "FALHOU: " + "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)

func maior_diferenca(a: Image, b: Image) -> float:
	var maior := 0.0
	for y in range(0, a.get_height(), 3):
		for x in range(0, a.get_width(), 3):
			var p := a.get_pixel(x, y)
			var q := b.get_pixel(x, y)
			maior = maxf(maior, maxf(absf(p.r - q.r), maxf(absf(p.g - q.g), absf(p.b - q.b))))
	return maior
