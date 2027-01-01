extends SceneTree
# mede: arquivo, física, tempo
# Prova as afirmações do SKILL.md que rodam sem janela: cena por código, sinais, remoção, importação, sintaxe antiga e comandos.

var falhas := 0
var pasta: DirAccess # projeto de rascunho; o Godot apaga a pasta no fim
var importacao := Thread.new() # abre o editor e é o passo lento: anda em paralelo com o resto

func confere(ok: bool, caso: String, detalhe := "") -> void:
	if not ok:
		falhas += 1
		print("FALHOU: %s (%s)" % [caso, detalhe])

func _initialize() -> void:
	await process_frame
	pasta = DirAccess.create_temp("forja")
	montar_projeto()
	comecar_importacao()
	testar_consulta()
	testar_cena()
	testar_inicio()
	await testar_sinais()
	await testar_remocao()
	await testar_migracao()
	if testar_importacao(): # sem ela, tudo dali para baixo falharia junto
		testar_comandos()
		testar_conferir()
		testar_rodar()
	print("OK" if falhas == 0 else "%d falha(s)" % falhas)
	quit(1 if falhas else 0)

func testar_consulta() -> void:
	pasta.copy("res://demo/consulta.gd", pasta.get_current_dir().path_join("consulta.gd"))
	var r := rodar(["--script", "res://consulta.gd", "--", "KinematicBody", "CharacterBody3D", "Node3D"])
	confere(r.codigo == 0 and "KinematicBody: não existe nesta versão" in r.saida, "a consulta não disse que a classe sumiu", fim(r.saida))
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
	antigos["atual"] = "signal x\n@export var a := 1\n@onready var b := name\nfunc f():\n\tawait x\n\tx.connect(f)"
	for i in antigos.size():
		escrever("rascunhos/v%d.gd" % i, "extends Node\n%s\n" % antigos.values()[i])
	escrever("varios.gd", "extends SceneTree\nfunc _initialize():\n\tfor i in 9:\n\t\tvar s = load(\"res://rascunhos/v%d.gd\" % i) if ResourceLoader.exists(\"res://rascunhos/v%d.gd\" % i) else null\n\t\tif s and s.can_instantiate():\n\t\t\tprint(\"compila \", i)\n\tquit()\n") # todos em uma abertura só
	var compila := rodar(["--script", "res://varios.gd"]).saida as String
	for i in antigos.size() - 1:
		confere(not "compila %d" % i in compila, "a sintaxe de Godot 3 passou no --check-only", antigos.keys()[i])
	confere("compila %d" % (antigos.size() - 1) in compila, "a coluna Atual não compila", fim(compila))

func comecar_importacao() -> void:
	Image.create(8, 8, false, Image.FORMAT_RGB8).save_png(pasta.get_current_dir().path_join("quadro.png"))
	escrever("ler.gd", "extends SceneTree\nfunc _initialize():\n\tquit(0 if ResourceLoader.exists(\"res://quadro.png\") and load(\"res://quadro.png\").get_width() == 8 else 3)\n")
	var antes := rodar(["--script", "res://ler.gd"])
	confere(antes.codigo == 3, "a imagem abriu sem importar: o passo do --import mudou", "código %d" % antes.codigo)
	escrever("solto.gd", "extends Node\nfunc f():\n\tvar x: int = \"a\"\n")
	importacao.start(func() -> Dictionary: return rodar(["--import"]))

func testar_importacao() -> bool:
	var importou: Dictionary = importacao.wait_to_finish()
	confere(not "solto.gd" in importou.saida and rodar(["--check-only", "--script", "res://solto.gd"]).codigo == 1, "o --import passou a acusar script que nenhuma cena usa: atualize os comandos")
	var depois := rodar(["--script", "res://ler.gd"])
	confere(depois.codigo == 0, "a imagem não abriu depois do --import", "código %d" % depois.codigo)
	return depois.codigo == 0

func testar_comandos() -> void:
	escrever("quebra.gd", "extends SceneTree\nfunc _initialize():\n\tquit()\n\tvar nada = null\n\tnada.sumir()\n")
	var r := rodar(["--script", "res://quebra.gd"])
	confere(r.codigo == 0 and "SCRIPT ERROR" in r.saida, "o Godot passou a sair com erro quando o script quebra: atualize o aviso", "código %d" % r.codigo)
	# Medido lá dentro: abrir o Godot em uma máquina ocupada leva mais do que os 3 s de jogo.
	escrever("tempo.gd", "extends SceneTree\nvar n := 0\nvar inicio := 0\nfunc _physics_process(_d):\n\tn += 1\n\tif n == 1:\n\t\tinicio = Time.get_ticks_msec()\n\tif n == 181:\n\t\tprint(\"levou \", Time.get_ticks_msec() - inicio)\n\t\tquit()\n\treturn false\n")
	r = rodar(["--fixed-fps", "60", "--script", "res://tempo.gd"])
	var gasto := int(r.saida.get_slice("levou ", 1)) if "levou " in r.saida else 9999
	print("3 s de jogo com --fixed-fps: %d ms" % gasto)
	confere(r.codigo == 0 and gasto < 2500, "3 s de jogo com --fixed-fps não rodaram mais rápido que o relógio", "%d ms" % gasto)

func montar_projeto() -> void:
	for p in ["addons/x", "rascunhos", "testes"]:
		pasta.make_dir_recursive(p)
	escrever("project.godot", "config_version=5\n[application]\nconfig/name=\"rascunho\"\nconfig/features=PackedStringArray(\"4.8\")\n[autoload]\nTelas=\"*res://telas.gd\"\nFundo=\"*res://fundo.gd\"\n")
	var outras := "".join(range(300).map(func(i: int) -> String: return "static func f%d(a: int) -> int:\n\treturn a + %d\n" % [i, i])) # script comprido demora a recompilar: a outra linha de execução sempre o pega pela metade, e não só com sorte
	escrever("conta.gd", "extends RefCounted\n" + outras + "static func espera() -> void:\n\tOS.delay_usec(50)\n")
	escrever("fundo.gd", "extends Node\nconst Conta := preload(\"conta.gd\")\nvar sair := false\nvar tarefa := WorkerThreadPool.add_task(contar)\nfunc contar() -> void:\n\twhile not sair:\n\t\tConta.espera()\nfunc _exit_tree() -> void:\n\tsair = true\n\tWorkerThreadPool.wait_for_task_completion(tarefa)\n") # um autoload que calcula o som em outra linha de execução, como o de audio-synthesis
	escrever("telas.gd", "extends Node\nfunc abrir(nome: String) -> void:\n\tprint(\"abriu \", nome)\n")
	escrever("carta.gd", "class_name Carta\nextends Node\nvar estado := {vida = 3}\nfunc jogar() -> int:\n\tTelas.abrir(\"carta\")\n\treturn estado.vida\n")
	escrever("quebrada.gd", "class_name Quebrada\nextends RefCounted\n") # compila por enquanto
	escrever("rascunhos/.gdignore", "")

func testar_conferir() -> void: # o testar_importacao já rodou o --import, sem estas duas classes
	var conferir := ["--quit-after", "600", "--script", ProjectSettings.globalize_path("res://demo/conferir.gd")]
	for sobra in ["solto.gd", "quebra.gd", "varios.gd"]:
		DirAccess.remove_absolute(caminho(sobra))
	escrever("nova.gd", "class_name Nova\nextends Node\n")
	var r := rodar(conferir)
	confere(r.codigo == 1 and "a classe Nova não está registrada" in r.saida, "o conferir.gd rodou sem o --import e não avisou", fim(r.saida))
	DirAccess.remove_absolute(caminho("nova.gd"))
	r = rodar(["--check-only", "--script", "res://carta.gd"])
	confere(r.codigo == 1 and "Identifier not found: Telas" in r.saida, "o --check-only passou a conhecer os autoloads: atualize os comandos", fim(r.saida))
	escrever("certo.gd", "extends Node\nvar mapa := {}\nfunc _input(evento: InputEvent) -> void:\n\tif evento is InputEventKey and evento.pressed:\n\t\tmapa.x = evento.keycode\n\t\tprint(mapa.x)\nfunc g(alvo) -> void:\n\talvo.LevarDano()\n\talvo.jogar()\n\talvo.append(mapa)\n")
	escrever("Alvo.cs", "public partial class Alvo : Godot.Node { public void LevarDano() { } }\n")
	r = rodar(conferir)
	confere(r.codigo == 0 and "OK, 9 scripts" in r.saida, "o conferir.gd reprovou Dictionary, InputEvent, autoload ou C#", fim(r.saida))
	var inventado := "extends Node\nfunc f(corpo: CharacterBody3D):\n\tcorpo.pular_alto()\n"
	confere(checar(inventado) == 0, "o --check-only passou a pegar nome inventado sozinho: atualize o passo 4")
	DirAccess.remove_absolute(caminho("t.gd"))
	escrever("addons/x/a.gd", inventado)
	escrever("addons/x/plugin.gd", "extends Node\nfunc apagar_tudo(_n): pass\n")
	escrever("rascunhos/b.gd", "isto não é código\n")
	escrever("telas.gd", "extends Node\nfunc abrir(nome: String) -> void:\n\tprint(\"abriu \", nome, 5 / 2)\n")
	escrever("errado.gd", inventado + "\tcorpo.pressa = 3\n\tvar x = get_node(\"A\").texto\nfunc g(alvo):\n\talvo.voar_longe()\n\talvo.apagar_tudo(5)\n")
	escrever("quebrada.gd", "class_name Quebrada\nextends RefCounted\nvar x: int = \"a\"\n")
	r = rodar(conferir)
	for linha: String in ["errado.gd:3: pular_alto não existe em CharacterBody3D", "errado.gd:4: pressa não existe em CharacterBody3D", "errado.gd:5: The local variable \"x\"", "errado.gd:5: texto não existe em Node",
			"errado.gd:7: voar_longe não existe em classe nenhuma", "quebrada.gd:3: Cannot assign", "telas.gd:3: Integer division"]:
		confere("res://" + linha in r.saida, "o conferir.gd não acusou", linha)
	for linha: String in ["\nres://errado.gd:8", "\nres://addons/", "\nres://rascunhos/", "\nres://certo.gd:", "\nres://carta.gd:"]:
		confere(not linha in r.saida, "o conferir.gd acusou o que está certo ou fica de fora", linha.strip_edges())
	confere(r.codigo == 1 and " em 10 scripts" in r.saida, "o conferir.gd achou problema e não saiu com 1", fim(r.saida))

func testar_rodar() -> void: # quebrada.gd está quebrada desde o teste anterior
	escrever("telas.gd", "extends Node\nfunc abrir(nome: String) -> void:\n\tprint(\"abriu \", nome)\n")
	pasta.copy("res://demo/rodar.gd", caminho("rodar.gd"))
	var toque := "\tvar som := AudioStreamPlayer.new()\n\tsom.stream = AudioStreamWAV.new()\n\tsom.stream.mix_rate = 22050\n\tsom.stream.data = PackedByteArray(range(256)) + PackedByteArray(range(256))\n\tsom.stream.loop_mode = 1\n\tsom.stream.loop_end = 512\n\troot.add_child(som)\n\tsom.play()\n\tawait create_timer(0.1).timeout\n"
	# O teste acaba logo depois de o servidor de som misturar: é quando ele mais demora a soltar o som, e não depende da sorte.
	toque += "\tvar antes := 0.0\n\twhile AudioServer.get_time_since_last_mix() >= antes:\n\t\tantes = AudioServer.get_time_since_last_mix()\n\t\tOS.delay_msec(1)\n"
	var rapido := ["--fixed-fps", "60"]
	var pedidos := []
	# As armadilhas do --script direto. Sem o --quit-after, os três primeiros não sairiam nunca.
	var direto := ["Carta.new().free()", "Quebrada.new()", "var nada = null\n\tnada.sumir()"]
	for i in direto.size():
		escrever("direto%d.gd" % i, "extends SceneTree\nfunc _initialize():\n\t%s\n\tprint(\"OK\")\n\tquit()\n" % direto[i])
		pedidos.append(rapido + ["--quit-after", "120", "--script", "res://direto%d.gd" % i])
	escrever("mudo.gd", "extends SceneTree\nfunc _initialize():\n\tawait process_frame\n" + toque + "\tquit()\n")
	const VEZES := 6 # em máquina engasgada, o servidor às vezes mistura de novo antes da saída
	for i in VEZES:
		pedidos.append(rapido + ["--script", "res://mudo.gd"])
	pasta.copy("res://demo/exemplo_carta.gd", caminho("testes/carta.gd"))
	var corpos := {
		"toca": "\tTelas.abrir(\"menu\")\n" + toque.replace("root.", "get_tree().root.").replace("await create", "await get_tree().create"),
		"acusa": "\tpush_error(\"a carta não chegou\")\n",
		"cai": "\tawait get_tree().process_frame\n\tvar nada = null\n\tnada.sumir()\n",
		"eterno": "\tawait get_tree().create_timer(1e9).timeout\n",
		"quebrado": "\tQuebrada.new()\n",
	}
	for nome: String in corpos:
		escrever("testes/%s.gd" % nome, "extends Node\nfunc testar() -> void:\n" + corpos[nome])
	var casos: Array[Array] = [["carta", "toca"], ["carta", "acusa"], ["cai"], ["eterno"], ["quebrado"], ["nao_existe"], []]
	for caso in casos + range(VEZES - 1).map(func(_i: int) -> Array: return casos[0]): # o primeiro, VEZES vezes: é o que toca
		pedidos.append(rapido + ["--quit-after", "3600", "--script", "res://rodar.gd", "--"] + caso.map(func(n: String) -> String: return "res://testes/%s.gd" % n))
	var saidas := []
	saidas.resize(pedidos.size())
	var grupo := WorkerThreadPool.add_group_task(func(i: int) -> void: saidas[i] = rodar(pedidos[i]), pedidos.size(), 4)
	WorkerThreadPool.wait_for_group_task_completion(grupo)
	for i in direto.size():
		confere(saidas[i].codigo == 0 and "SCRIPT ERROR" in saidas[i].saida and not "OK" in saidas[i].saida, "o --script direto mudou: atualize as armadilhas", "%s: %s" % [direto[i], fim(saidas[i].saida)])
	confere(saidas.slice(3, 3 + VEZES).any(func(r: Dictionary) -> bool: return "leaked at exit" in r.saida), "sair com som tocando deixou de acusar vazamento: atualize a armadilha")
	saidas = saidas.slice(3 + VEZES)
	for i in casos.size():
		var r: Dictionary = saidas[i]
		var certo := i == 0
		confere(r.codigo == (0 if certo else 1) and ("\nOK\n" in r.saida) == certo and ("FALHOU" in r.saida) != certo, "o rodar.gd errou o resultado de um teste", "%s: código %d, %s" % [casos[i], r.codigo, fim(r.saida)])
	confere("abriu carta" in saidas[0].saida and "abriu menu" in saidas[0].saida, "o teste aberto pelo rodar.gd não usou a classe e o autoload", fim(saidas[0].saida))
	for r: Dictionary in saidas.slice(casos.size()) + [saidas[0]]:
		confere(not "leaked at exit" in r.saida, "o rodar.gd saiu com som tocando", fim(r.saida))

## O fim da saída em uma linha, sem os erros da engine: a bancada contaria "ERROR:" como erro deste teste.
func fim(saida: String) -> String:
	var linhas := Array(saida.split("\n", false)).filter(func(l: String) -> bool: return not l.begins_with(" ") and not "rror" in l and not "ERROR" in l)
	return " / ".join(linhas).right(200)

func caminho(nome: String) -> String:
	return pasta.get_current_dir().path_join(nome)

func escrever(nome: String, texto: String) -> void:
	var f := FileAccess.open(caminho(nome), FileAccess.WRITE)
	f.store_string(texto)
	f.close()

func rodar(args: Array) -> Dictionary:
	var saida := []
	var codigo := OS.execute(OS.get_executable_path(), ["--headless", "--path", pasta.get_current_dir()] + args, saida, true)
	return {codigo = codigo, saida = saida[0]}

func checar(codigo_gd: String) -> int:
	escrever("t.gd", codigo_gd)
	return rodar(["--check-only", "--script", "res://t.gd"]).codigo
