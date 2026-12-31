# render: forward_plus, mobile, gl_compatibility
extends SceneTree
# mede: pixels
# Uma placa de 1 m de largura e 3 m de altura, com o sol a 25° do horizonte, vista de cima. A sombra é um retângulo no chão:
# mede a largura da borda lateral (de 10% a 90% da luz) perto do pé e longe dele, o comprimento e as listras no chão ao sol.

const PERTO := 0.3 # metros do pé da placa
const LONGE := 5.5

var cam := Camera3D.new()
var foto: Image
var pleno := 1.0 # luz do chão ao sol
var falhas: Array[String] = []

func ligar_sombra(sol: DirectionalLight3D) -> void:
	# trecho: sombra
	sol.shadow_enabled = true
	sol.directional_shadow_max_distance = 80.0  # em metros: a mesma textura de sombra se espalha por esta distância
	sol.light_angular_distance = 0.5            # tamanho aparente do sol, em graus: a borda abre com a distância. Só no Forward+
	# fim: sombra

func exigir(ok: bool, caso: String) -> void:
	if not ok:
		falhas.append(caso)

func caixa(tamanho: Vector3, posicao: Vector3) -> void:
	var m := MeshInstance3D.new()
	m.mesh = BoxMesh.new()
	m.mesh.size = tamanho
	m.position = posicao
	m.material_override = StandardMaterial3D.new()
	m.material_override.metallic_specular = 0.0 # o chão só espalha luz, sem brilho
	root.add_child(m)

func fotografar() -> void:
	for i in 4:
		await process_frame
	await RenderingServer.frame_post_draw
	foto = root.get_texture().get_image()

## Luz linear no ponto do chão, misturando os 4 pixels em volta. 1 é o chão ao sol.
func luz(x: float, z: float) -> float:
	var q := cam.unproject_position(Vector3(x, 0, z)) - Vector2(0.5, 0.5)
	var c := Vector2i(q)
	var f := q - Vector2(c)
	var v := func(dx: int, dy: int) -> float: return foto.get_pixel(c.x + dx, c.y + dy).srgb_to_linear().get_luminance()
	return lerpf(lerpf(v.call(0, 0), v.call(1, 0), f.x), lerpf(v.call(0, 1), v.call(1, 1), f.x), f.y) / pleno

## Largura da borda lateral da sombra, em cm, a tantos metros do pé da placa.
func borda(distancia: float) -> int:
	var cm := 0
	for k in range(-60, 60):
		var v := luz(distancia, 0.5 + k * 0.01)
		if v > 0.1 and v < 0.9:
			cm += 1
	return cm

## Parte do chão ao sol que ficou escura, em %.
func listras() -> float:
	var escuros := 0
	for x in 40:
		for z in 12:
			if luz(x * 0.1 - 1.0, 1.0 + z * 0.1) < 0.9:
				escuros += 1
	return escuros / 4.8

func _initialize() -> void:
	var metodo := RenderingServer.get_current_rendering_method()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color.BLACK
	var mundo := WorldEnvironment.new()
	mundo.environment = env
	root.add_child(mundo)
	var sol := DirectionalLight3D.new()
	sol.rotation_degrees = Vector3(-25, -90, 0) # a sombra vai para +X
	root.add_child(sol)
	root.add_child(cam)
	cam.look_at_from_position(Vector3(2.5, 6, 0.01), Vector3(2.5, 0, 0), Vector3.FORWARD)
	caixa(Vector3(60, 0.2, 60), Vector3(0, -0.1, 0))
	caixa(Vector3(0.1, 3, 1), Vector3(-0.05, 1.5, 0))
	await fotografar()
	pleno = luz(2, 1.5)
	var sem := luz(2, 0)

	ligar_sombra(sol)
	await fotografar()
	var com := luz(2, 0)
	var perto := borda(PERTO)
	var longe := borda(LONGE)
	var limpas := listras()
	var fim := 0.0
	for k in 700:
		if luz(k * 0.01, 0) < 0.5:
			fim = k * 0.01
	print("%s: meio da sombra com %.2f da luz (%.2f sem sombra); borda de %d cm no pé e %d cm longe; %.2f m de sombra para %.2f m pela altura do sol; %.0f%% de listras" % [metodo, com, sem, perto, longe, fim, 3.0 / tan(deg_to_rad(25)), limpas])

	sol.light_angular_distance = 2.0
	await fotografar()
	var nublado := [borda(PERTO), borda(LONGE)]
	sol.light_angular_distance = 0.0
	await fotografar()
	var fixa := borda(LONGE)
	sol.shadow_blur = 3.0
	await fotografar()
	var borrada := borda(LONGE)
	sol.shadow_blur = 1.0
	sol.directional_shadow_max_distance = 400.0
	await fotografar()
	var esticada := borda(LONGE)
	sol.directional_shadow_max_distance = 80.0
	sol.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	await fotografar()
	var sem_cascata := borda(LONGE)
	sol.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	sol.shadow_normal_bias = 1.0
	await fotografar()
	var listradas := listras()
	print("%s, borda no pé e longe com light_angular_distance em 2: %d e %d cm. Com 0, longe: %d cm; com shadow_blur em 3: %d cm; com 400 m de alcance: %d cm; sem cascatas: %d cm. Com shadow_normal_bias em 1: %.0f%% de listras" % [metodo, nublado[0], nublado[1], fixa, borrada, esticada, sem_cascata, listradas])

	var pcss := metodo == "forward_plus"
	exigir(sem > 0.95 and com < 0.1, "a placa projeta sombra no chão")
	exigir(fim > 6.2 and fim < 6.6, "a sombra encosta no pé e acaba onde a altura do sol manda")
	exigir(limpas < 1.0, "não há listras no chão ao sol")
	exigir(longe < 9, "com 80 m de alcance a borda longe do pé é nítida")
	exigir(esticada > fixa * 2 and sem_cascata > fixa * 2, "alcance de 400 m ou uma cascata só deixam a borda mais larga")
	if pcss:
		exigir(longe > perto * 2, "a borda abre com a distância")
	else:
		exigir(absi(nublado[1] - fixa) < 2, "fora do Forward+ o tamanho do sol não muda a borda")
	if metodo == "gl_compatibility":
		exigir(borrada == fixa, "no Compatibility o shadow_blur não muda a borda")
		exigir(listradas > 20.0, "no Compatibility, shadow_normal_bias em 1 traz listras")
	else:
		exigir(borrada > fixa * 1.5, "o shadow_blur alarga a borda")
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
