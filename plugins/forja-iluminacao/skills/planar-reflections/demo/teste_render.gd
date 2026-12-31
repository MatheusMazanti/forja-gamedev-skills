# render: forward_plus, mobile, gl_compatibility
extends SceneTree
# mede: pixels
# Uma sala de 8 x 3 x 8 m com piso liso e um painel vermelho na parede do fundo. Mede onde o vermelho aparece no piso
# com SSR e com ReflectionProbe, primeiro com o painel na tela e depois com ele logo acima da borda.

const SALA := Vector3(8, 3, 8)
const PAINEL := Vector3(-1.5, 2.2, -4)
const NA_TELA := Vector3(0, -0.2, -1.4)      # para onde a câmera olha
const FORA_DA_TELA := Vector3(0, -1.6, -0.8)

var cam := Camera3D.new()
var forca := 0.0 # quanto vermelho havia no lugar certo na última medida
var falhas: Array[String] = []

func ligar_ssr(env: Environment, piso: StandardMaterial3D) -> void:
	# trecho: ssr
	env.ssr_enabled = true  # só existe no Forward+
	piso.roughness = 0.1    # o reflexo enfraquece até 0,6 e some em 0,7
	# fim: ssr

func por_sonda(mundo: Node3D, sala: Vector3, centro: Vector3) -> ReflectionProbe:
	# trecho: sonda
	var sonda := ReflectionProbe.new()
	sonda.size = sala + Vector3.ONE * 0.02 # a sala por dentro, mais 1 cm de cada lado: com a medida exata, o piso fica sem reflexo
	sonda.position = centro                # no meio da sala, também na altura
	sonda.box_projection = true            # sem isto, o reflexo cai no lugar errado
	sonda.blend_distance = 0.0             # com 1, o padrão, a sonda perde a força a 1 m da borda, e o piso fica sem reflexo
	mundo.add_child(sonda)
	# fim: sonda
	return sonda

# trecho: camadas
## Partículas, folhagem e efeitos continuam na tela, mas a sonda deixa de desenhar.
func tirar_da_sonda(sonda: ReflectionProbe, fora: Array[VisualInstance3D]) -> void:
	for objeto in fora:
		objeto.layers = 1 << 1    # só a camada 2; a Camera3D vê todas de fábrica
	sonda.cull_mask &= ~(1 << 1)  # e a sonda, todas menos ela
# fim: camadas

func exigir(ok: bool, caso: String) -> void:
	if not ok:
		falhas.append(caso)

func caixa(mundo: Node3D, tamanho: Vector3, posicao: Vector3, material: Material) -> MeshInstance3D:
	var m := MeshInstance3D.new()
	m.mesh = BoxMesh.new()
	m.mesh.size = tamanho
	m.position = posicao
	m.material_override = material
	mundo.add_child(m)
	return m

func fotografar() -> Image:
	for i in 10: # a sonda leva alguns quadros para ficar pronta
		await process_frame
	await RenderingServer.frame_post_draw
	return root.get_texture().get_image()

## Distância, em pixels, entre o vermelho visto no piso e o lugar onde um espelho o mostraria. Devolve 999 se não há vermelho.
func erro() -> float:
	var foto := await fotografar()
	var espelhado := cam.unproject_position(PAINEL * Vector3(1, -1, 1)) # um espelho no chão mostra o painel à mesma distância, para baixo
	var no_lugar := foto.get_pixelv(Vector2i(espelhado))
	forca = no_lugar.r - (no_lugar.g + no_lugar.b) / 2.0
	var soma := Vector2.ZERO
	var peso := 0.0
	for y in range(maxi(0, int(espelhado.y) - 60), 360, 2):
		for x in range(0, 640, 2):
			var c := foto.get_pixel(x, y)
			var vermelho := c.r - (c.g + c.b) / 2.0
			if vermelho > 0.05 and vermelho < 0.9: # acima disso é o próprio painel
				soma += Vector2(x + 0.5, y + 0.5) * vermelho
				peso += vermelho
	return 999.0 if peso < 5.0 else (soma / peso).distance_to(espelhado)

func _initialize() -> void:
	var metodo := RenderingServer.get_current_rendering_method()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.WHITE
	env.ambient_light_energy = 0.2
	var ambiente := WorldEnvironment.new()
	ambiente.environment = env
	root.add_child(ambiente)
	var mundo := Node3D.new()
	root.add_child(mundo)
	root.add_child(cam)
	var piso := StandardMaterial3D.new()
	piso.albedo_color = Color(0.2, 0.2, 0.2)
	piso.roughness = 0.1
	var reboco := StandardMaterial3D.new()
	var tinta := StandardMaterial3D.new()
	tinta.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	tinta.albedo_color = Color.RED
	caixa(mundo, Vector3(SALA.x, 0.2, SALA.z), Vector3(0, -0.1, 0), piso)
	caixa(mundo, Vector3(SALA.x, 0.2, SALA.z), Vector3(0, SALA.y + 0.1, 0), reboco)
	for lado in [-1, 1]:
		caixa(mundo, Vector3(SALA.x, SALA.y, 0.2), Vector3(0, SALA.y / 2, lado * (SALA.z / 2 + 0.1)), reboco)
		caixa(mundo, Vector3(0.2, SALA.y, SALA.z), Vector3(lado * (SALA.x / 2 + 0.1), SALA.y / 2, 0), reboco)
	var painel := caixa(mundo, Vector3(1, 1, 0.04), PAINEL, tinta)

	cam.look_at_from_position(Vector3(1.5, 1.6, 2), NA_TELA)
	var sem := await erro()
	ligar_ssr(env, piso)
	var ssr := await erro()
	var liso := forca
	piso.roughness = 0.5
	await erro()
	var meio := forca
	piso.roughness = 0.7
	await erro()
	var fosco := forca
	piso.roughness = 0.1
	cam.look_at_from_position(Vector3(1.5, 1.6, 2), FORA_DA_TELA)
	var ssr_fora := await erro()
	env.ssr_enabled = false
	var sem_sonda := await erro()
	var sonda := por_sonda(mundo, SALA, Vector3(0, SALA.y / 2, 0))
	var com_sonda := await erro()
	sonda.size += Vector3.ONE * 2.0
	var folgada := await erro()
	sonda.size -= Vector3.ONE * 2.0
	tirar_da_sonda(sonda, [painel])
	var sem_painel := await erro()
	cam.look_at_from_position(Vector3(1.5, 1.6, 2), NA_TELA)
	var no_lugar := (await fotografar()).get_pixelv(Vector2i(cam.unproject_position(PAINEL)))
	print("%s, erro do reflexo em px (999 = não aparece): sem nada %.1f; SSR %.1f; SSR com o painel fora da tela %.1f" % [metodo, sem, ssr, ssr_fora])
	print("%s, força do reflexo no SSR: %.2f com roughness 0,1, %.2f com 0,5 e %.2f com 0,7" % [metodo, liso, meio, fosco])
	print("%s, painel fora da tela: sem nada %.1f, com a sonda %.1f, com a sonda 2 m maior que a sala %.1f" % [metodo, sem_sonda, com_sonda, folgada])
	print("%s, painel fora das camadas da sonda: %.1f; na tela, ele continua com vermelho %.2f" % [metodo, sem_painel, no_lugar.r])
	if metodo == "forward_plus":
		exigir(sem == 999.0 and ssr < 8.0, "o SSR reflete o painel no piso")
		exigir(meio < liso * 0.7 and meio > 0.01 and fosco < 0.005, "o SSR enfraquece com a roughness e some em 0,7")
	else:
		exigir(ssr == 999.0, "fora do Forward+ não há SSR")
	exigir(ssr_fora == 999.0, "o SSR não mostra o que está fora da tela")
	# Certa, erra até 1,7 px; com a sonda na altura do piso, 4,6.
	exigir(sem_sonda == 999.0 and com_sonda < 3.0, "a sonda mostra o painel no lugar certo, mesmo fora da tela")
	exigir(sem_painel == 999.0 and no_lugar.r > 0.9 and no_lugar.g < 0.1, "o que sai das camadas da sonda some só do reflexo")
	exigir(folgada > 12.0, "caixa maior que a sala desloca o reflexo")
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
