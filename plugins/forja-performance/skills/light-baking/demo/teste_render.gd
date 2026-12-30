# render: gl_compatibility
extends SceneTree
## Monta uma cena, assa pelo editor em linha de comando e confere que a luz e a sombra vêm da textura, sem nenhuma lâmpada.

const CENA := "res://fase.tscn"
const SEM_UV2 := "res://sem_uv2.tscn"  # aponta para o lightmap de CENA, mas nenhuma malha dela pode ser assada
var falhas: Array[String] = []

func exigir(ok: bool, caso: String, medido: String) -> void:
	if not ok:
		falhas.append("%s (%s)" % [caso, medido])

func montar_cena() -> Node3D:
	var raiz := Node3D.new()
	var chao := MeshInstance3D.new()
	chao.mesh = PlaneMesh.new()
	chao.mesh.size = Vector2(8, 8)
	var caixa := MeshInstance3D.new()
	caixa.mesh = BoxMesh.new()
	caixa.position = Vector3(0, 0.5, 0)
	for malha: MeshInstance3D in [chao, caixa]:
		malha.mesh.add_uv2 = true  # malha importada: Meshes > Light Baking = Static Lightmaps
		malha.gi_mode = GeometryInstance3D.GI_MODE_STATIC
	var lampada := OmniLight3D.new()
	lampada.position = Vector3(-2, 2, 0)
	lampada.omni_range = 10.0
	lampada.light_energy = 3.0
	lampada.light_bake_mode = Light3D.BAKE_STATIC  # some do cálculo em tempo real depois de assada
	var gi := LightmapGI.new()
	gi.quality = LightmapGI.BAKE_QUALITY_LOW
	gi.bounces = 2
	gi.texel_scale = 1.0
	var camera := Camera3D.new()
	camera.position = Vector3(0, 8, 0)
	camera.rotation_degrees = Vector3(-90, 0, 0)
	var nomes := {"Chao": chao, "Caixa": caixa, "Lampada": lampada, "GI": gi, "Camera": camera}
	for nome: String in nomes:
		nomes[nome].name = nome
		raiz.add_child(nomes[nome])
		nomes[nome].owner = raiz
	return raiz

func ligar_plugin() -> void:
	var projeto := FileAccess.open("res://project.godot", FileAccess.READ_WRITE)
	projeto.seek_end()
	projeto.store_string("\n[editor_plugins]\nenabled=PackedStringArray(\"res://demo/assar_lightmap/plugin.cfg\")\n")
	projeto.close()

func salvar(raiz: Node, arquivo: String) -> void:
	var pacote := PackedScene.new()
	pacote.pack(raiz)
	ResourceSaver.save(pacote, arquivo)
	raiz.free()

## Devolve vazio se deu certo, ou o código de saída e o recado do plugin.
func assar(cena: String) -> String:
	var saida := []
	var codigo := OS.execute(OS.get_executable_path(), ["--editor", "--rendering-method", "gl_compatibility", "--audio-driver", "Dummy",
		"--path", ProjectSettings.globalize_path("res://"), "--", "--assar=" + cena], saida, true)
	var texto := "".join(saida)
	return "" if codigo == 0 else "código %d: %s" % [codigo, texto.substr(maxi(0, texto.rfind("assar_lightmap:"))).left(300)]

## Brilho médio, de 0 a 1, do chão claro (à esquerda da caixa) e do chão na sombra (à direita).
func brilhos() -> Vector2:
	for i in 3:
		await RenderingServer.frame_post_draw
	var imagem := root.get_texture().get_image()
	var meio := imagem.get_size() / 2
	return Vector2(imagem.get_pixel(meio.x - 60, meio.y).get_luminance(), imagem.get_pixel(meio.x + 60, meio.y).get_luminance())

func _initialize() -> void:
	RenderingServer.set_default_clear_color(Color.BLACK)
	salvar(montar_cena(), CENA)
	ligar_plugin()
	var erro := assar(CENA)
	exigir(erro.is_empty(), "o editor assa a cena pela linha de comando", erro)
	var cena: Node3D = ResourceLoader.load(CENA, "", ResourceLoader.CACHE_MODE_IGNORE_DEEP).instantiate()
	root.add_child(cena)
	var gi: LightmapGI = cena.get_node("GI")
	exigir(gi.light_data != null and gi.light_data.get_user_count() == 2, "o bake cobre as duas malhas", str(gi.light_data))
	cena.get_node("Lampada").free()
	var assado: Vector2 = await brilhos()
	gi.light_data = null
	var apagado: Vector2 = await brilhos()
	exigir(assado.x > 0.2 and apagado.x < 0.05, "sem nenhuma lâmpada, a luz vem do lightmap", "%.2f com ele e %.2f sem ele" % [assado.x, apagado.x])
	exigir(assado.y < assado.x * 0.5, "a sombra da caixa está assada", "%.2f no claro e %.2f na sombra" % [assado.x, assado.y])

	# Segunda cena no mesmo projeto: ao abrir, o editor volta sozinho para a primeira.
	cena = ResourceLoader.load(CENA, "", ResourceLoader.CACHE_MODE_IGNORE_DEEP).instantiate()
	for malha: String in ["Chao", "Caixa"]:
		cena.get_node(malha).mesh.add_uv2 = false
	salvar(cena, SEM_UV2)
	erro = assar(SEM_UV2)
	exigir(not erro.contains("não abriu"), "assa a cena pedida, e não a que ficou aberta da última vez", erro)
	exigir(erro.begins_with("código 1") and erro.contains("não gravou"), "bake que falha sai com código 1, mesmo com um lightmap antigo na cena", erro if erro else "código 0")

	print("claro %.2f, sombra %.2f, sem lightmap %.2f" % [assado.x, assado.y, apagado.x])
	print("OK" if falhas.is_empty() else "FALHOU: " + "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)
