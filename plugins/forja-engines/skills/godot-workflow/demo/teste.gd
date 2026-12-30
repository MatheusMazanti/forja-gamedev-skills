extends SceneTree
# mede: arquivo, física, tempo
# Prova as afirmações do SKILL.md que rodam sem janela: cena por código, sinais, remoção, importação, sintaxe antiga e comandos.

var falhas := 0
var pasta: DirAccess # projeto de rascunho; o Godot apaga a pasta no fim

func confere(ok: bool, caso: String, detalhe := "") -> void:
	if not ok:
		falhas += 1
		print("FALHOU: %s (%s)" % [caso, detalhe])

func _initialize() -> void:
	await process_frame
	pasta = DirAccess.create_temp("forja")
	escrever("project.godot", "config_version=5\n[application]\nconfig/name=\"rascunho\"\n")
	testar_consulta()
	testar_cena()
	testar_inicio()
	await testar_sinais()
	await testar_remocao()
	await testar_migracao()
	testar_importacao()
	testar_comandos()
	testar_avisos()
	print("OK" if falhas == 0 else "%d falha(s)" % falhas)
	quit(1 if falhas else 0)

func testar_consulta() -> void:
	pasta.copy("res://demo/consulta.gd", pasta.get_current_dir().path_join("consulta.gd"))
	var r := rodar(["--script", "res://consulta.gd", "--", "KinematicBody", "CharacterBody3D", "Node3D"])
	confere(r.codigo == 0 and "KinematicBody: não existe nesta versão" in r.saida, "a consulta não disse que a classe sumiu", r.saida.left(200))
	for metodo: String in ["CharacterBody3D.move_and_slide()", "CharacterBody3D.set_velocity(velocity)", "Node3D.look_at(target, up, use_model_front)"]:
		confere(metodo + "\n" in r.saida, "a consulta não mostrou o método com os argumentos", metodo)
	confere(not "CharacterBody3D.queue_free(" in r.saida, "a consulta misturou os métodos herdados", "%d linhas" % r.saida.count("\n"))

func testar_cena() -> void:
	var raiz := Node3D.new()
	raiz.name = "Fase"
	var corpo := StaticBody3D.new()
	corpo.name = "Chao"
	raiz.add_child(corpo)
	corpo.owner = raiz # sem owner, o nó não é gravado
	var forma := CollisionShape3D.new()
	forma.name = "Forma"
	forma.shape = BoxShape3D.new()
	corpo.add_child(forma)
	forma.owner = raiz
	var esquecido := Node3D.new()
	esquecido.name = "Esquecido"
	raiz.add_child(esquecido)
	var pacote := PackedScene.new()
	var arquivo := pasta.get_current_dir().path_join("fase.tscn")
	confere(pacote.pack(raiz) == OK and ResourceSaver.save(pacote, arquivo) == OK, "a cena montada por código não foi gravada")
	raiz.free()
	var volta: Node = (load(arquivo) as PackedScene).instantiate()
	confere(volta.has_node("Chao/Forma") and volta.get_node("Chao/Forma").shape is BoxShape3D, "a cena recarregada perdeu nós com owner")
	confere(not volta.has_node("Esquecido"), "nó sem owner foi gravado: a regra do owner mudou")
	volta.free()

# Um filho gravado na cena só existe depois do _init do pai. O @onready espera.
func testar_inicio() -> void:
	var codigo := GDScript.new()
	codigo.source_code = "extends Node\nvar no_init := true\n@onready var no_ready := has_node(\"Filho\")\nfunc _init():\n\tno_init = has_node(\"Filho\")\n"
	codigo.reload()
	var raiz := Node.new()
	raiz.set_script(codigo)
	var filho := Node.new()
	filho.name = "Filho"
	raiz.add_child(filho)
	filho.owner = raiz
	var pacote := PackedScene.new()
	pacote.pack(raiz)
	raiz.free()
	var no := pacote.instantiate()
	root.add_child(no)
	confere(not no.no_init, "o _init já enxerga os filhos da cena: atualize a armadilha")
	confere(no.no_ready, "o @onready não achou o filho da cena")
	no.free()

func testar_sinais() -> void:
	var botao := Button.new()
	root.add_child(botao)
	var conta := [0]
	var ao_apertar := func(): conta[0] += 1
	botao.pressed.connect(ao_apertar)
	botao.pressed.emit()
	confere(conta[0] == 1 and botao.pressed.is_connected(ao_apertar), "sinal ligado por código não disparou", "%d vez(es)" % conta[0])
	botao.pressed.disconnect(ao_apertar)
	botao.pressed.emit()
	confere(conta[0] == 1, "sinal desligado continuou disparando")
	create_timer(0.02).timeout.connect(botao.pressed.emit)
	await botao.pressed # se não disparar, o teste estoura o tempo da bancada
	botao.queue_free() # apagar na hora daria erro: o sinal ainda está saindo do botão

# trecho: vivo
# Serve para nó, recurso ou variável de um objeto que já sumiu.
func vivo(no) -> bool:
	return is_instance_valid(no) and not no.is_queued_for_deletion()
# fim: vivo

func testar_remocao() -> void:
	var inimigo := Node.new()
	root.add_child(inimigo)
	var area := Area3D.new()
	inimigo.add_child(area)
	confere(vivo(inimigo), "nó em uso contou como removido")
	inimigo.queue_free()
	confere(is_instance_valid(inimigo), "is_instance_valid já nega no mesmo quadro: atualize a armadilha")
	confere(not vivo(inimigo), "nó na fila do queue_free ainda contou como vivo")
	confere(vivo(area), "a marca do queue_free passou a descer para os filhos: atualize a armadilha")
	confere(not vivo(area.get_parent()), "o dono de uma área removida ainda contou como vivo")
	await process_frame
	confere(not vivo(inimigo), "nó apagado contou como vivo")

func testar_migracao() -> void:
	for nome: String in ["CharacterBody3D", "Node3D", "TileMapLayer", "Trail3D"]:
		confere(ClassDB.class_exists(nome), "a coluna Atual cita classe que não existe", nome)
	for nome: String in ["KinematicBody", "Spatial"]:
		confere(not ClassDB.class_exists(nome), "a coluna Antigo cita classe que ainda existe", nome)
	var cena := PackedScene.new()
	confere(cena.has_method("instantiate") and not cena.has_method("instance"), "instance() e instantiate() trocados")
	var corpo := CharacterBody3D.new()
	root.add_child(corpo)
	corpo.velocity = Vector3(6, 0, 0)
	await physics_frame
	corpo.move_and_slide()
	print("move_and_slide(): %.2f m em um passo" % corpo.position.x)
	confere(corpo.position.x > 0.05, "move_and_slide() sem argumento não moveu o corpo", str(corpo.position))
	corpo.free()
	var antigos := {"yield": "func f():\n\tyield(self, \"x\")", "export var": "export var a = 1", "onready var": "onready var a = 1",
		"connect com texto": "signal x\nfunc f():\n\tconnect(\"x\", self, \"f\")",
		"move_and_slide com argumentos": "func f(corpo: CharacterBody3D):\n\tcorpo.move_and_slide(Vector3.ZERO, Vector3.UP)"}
	for nome: String in antigos:
		confere(checar("extends Node\n" + antigos[nome] + "\n") == 1, "a sintaxe de Godot 3 passou no --check-only", nome)
	confere(checar("extends Node\nsignal x\n@export var a := 1\n@onready var b := name\nfunc f():\n\tawait x\n\tx.connect(f)\n") == 0, "a coluna Atual não compila")

func testar_importacao() -> void:
	Image.create(8, 8, false, Image.FORMAT_RGB8).save_png(pasta.get_current_dir().path_join("quadro.png"))
	escrever("ler.gd", "extends SceneTree\nfunc _initialize():\n\tquit(0 if ResourceLoader.exists(\"res://quadro.png\") and load(\"res://quadro.png\").get_width() == 8 else 3)\n")
	var antes := rodar(["--script", "res://ler.gd"])
	confere(antes.codigo == 3, "a imagem abriu sem importar: o passo do --import mudou", "código %d" % antes.codigo)
	escrever("solto.gd", "extends Node\nfunc f():\n\tvar x: int = \"a\"\n")
	var importou := rodar(["--import"])
	confere(not "solto.gd" in importou.saida and rodar(["--check-only", "--script", "res://solto.gd"]).codigo == 1, "o --import passou a acusar script que nenhuma cena usa: atualize os comandos")
	var depois := rodar(["--script", "res://ler.gd"])
	confere(depois.codigo == 0, "a imagem não abriu depois do --import", "código %d" % depois.codigo)

func testar_comandos() -> void:
	escrever("quebra.gd", "extends SceneTree\nfunc _initialize():\n\tquit()\n\tvar nada = null\n\tnada.sumir()\n")
	var r := rodar(["--script", "res://quebra.gd"])
	confere(r.codigo == 0 and "SCRIPT ERROR" in r.saida, "o Godot passou a sair com erro quando o script quebra: atualize o aviso", "código %d" % r.codigo)
	escrever("tempo.gd", "extends SceneTree\nvar n := 0\nfunc _physics_process(_d):\n\tn += 1\n\tif n == 180:\n\t\tquit()\n\treturn false\n")
	var inicio := Time.get_ticks_msec()
	r = rodar(["--fixed-fps", "60", "--script", "res://tempo.gd"])
	var gasto := Time.get_ticks_msec() - inicio
	print("3 s de jogo com --fixed-fps: %d ms" % gasto)
	confere(r.codigo == 0 and gasto < 2500, "3 s de jogo com --fixed-fps não rodaram mais rápido que o relógio", "%d ms" % gasto)

# Muda o project.godot do rascunho, então é o último.
func testar_avisos() -> void:
	var inventado := "func f(corpo: CharacterBody3D):\n\tcorpo.pular_alto()\n"
	var antigo := "func g(cena: PackedScene):\n\tcena.instance()\n"
	var campo := "func h(corpo: CharacterBody3D):\n\tcorpo.velocidade = 3\n"
	confere(checar("extends Node\n" + inventado + antigo + campo) == 0, "o --check-only passou a pegar nome inventado sozinho: atualize o passo 4")
	escrever("project.godot", "config_version=5\n[application]\nconfig/name=\"rascunho\"\n" + FileAccess.get_file_as_string("res://demo/avisos.cfg"))
	for codigo: String in [inventado, antigo, campo]:
		confere(checar("extends Node\n" + codigo) == 1, "nome inventado passou no --check-only com os avisos ligados", codigo.get_slice("\t", 1))
	confere(checar("extends Node\nfunc f(corpo: CharacterBody3D):\n\tcorpo.velocity = Vector3.UP\n\tcorpo.move_and_slide()\n") == 0, "os avisos ligados acusaram código certo")
	pasta.make_dir_recursive("addons/x")
	escrever("addons/x/a.gd", "extends Node\n" + inventado)
	confere(rodar(["--check-only", "--script", "res://addons/x/a.gd"]).codigo == 0, "os avisos acusaram um addon")

func escrever(nome: String, texto: String) -> void:
	var f := FileAccess.open(pasta.get_current_dir().path_join(nome), FileAccess.WRITE)
	f.store_string(texto)
	f.close()

func rodar(args: Array) -> Dictionary:
	var saida := []
	var codigo := OS.execute(OS.get_executable_path(), ["--headless", "--path", pasta.get_current_dir()] + args, saida, true)
	return {codigo = codigo, saida = saida[0]}

func checar(codigo_gd: String) -> int:
	escrever("t.gd", codigo_gd)
	return rodar(["--check-only", "--script", "res://t.gd"]).codigo
