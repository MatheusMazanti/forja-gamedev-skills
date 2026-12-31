extends Node
## A cola: abre o jogo, troca de tela e salva. A regra está em regras/, o desenho em arte/ e telas/.

const ARQUIVO := "user://peleja.save"
var jornada: Jornada
var _luta: Luta
var _avisou := false # que não deu para salvar

func _ready() -> void:
	get_tree().auto_accept_quit = false # quem fecha a janela passa por _sair()
	Tema.usar()
	get_window().size_changed.connect(_escala)
	_escala()
	Opcoes.aplicar = {
		&"musica": func(v): Som.volume(&"Musica", v),
		&"efeitos": func(v): Som.volume(&"Efeitos", v),
		&"idioma": func(v): TranslationServer.set_locale(v if v else "pt_BR" if OS.get_locale_language() == "pt" else "en"),
		&"tela_cheia": func(v): get_window().mode = Window.MODE_FULLSCREEN if v else Window.MODE_WINDOWED,
	}
	Opcoes.carregar()
	capa()

func _notification(o_que: int) -> void:
	if o_que == NOTIFICATION_WM_CLOSE_REQUEST:
		_sair()
	elif o_que == NOTIFICATION_APPLICATION_PAUSED:
		Opcoes.salvar()

## Uma unidade é 1 pixel em 1280x720 e cresce com a tela. No celular deitado sobram 440 unidades de altura: menos que isso esmaga a mão, e mais encolhe a letra.
func _escala() -> void:
	var tela := Vector2(get_window().size)
	var cabe := minf(tela.x / 1280, tela.y / 720)
	var densidade := DisplayServer.screen_get_scale(get_window().current_screen)
	get_window().content_scale_factor = minf(maxf(cabe, densidade), minf(tela.x / 850, tela.y / 440))

# ---- telas ----

func capa() -> void:
	Telas.limpar()
	Som.andamento(1.0)
	var t := Capa.new()
	var salvo := Salvar.ler(ARQUIVO)
	var guardada: Jornada = Jornada.abrir(salvo.dados) if salvo.estado == Salvar.Estado.PRONTO else null
	var no_meio: bool = guardada != null and guardada.e.fase in ["luta", "premio"]
	if no_meio:
		t.botao("CONTINUAR", func():
			jornada = guardada
			lutar())
	t.botao("NOVA", _perguntar if no_meio else nova)
	t.botao("OPCOES", opcoes)
	if not OS.has_feature("web") and not OS.has_feature("mobile"):
		t.botao("SAIR", _sair)
	Telas.abrir(t, Telas.FIXA)
	if salvo.estado != Salvar.Estado.NAO_EXISTE and guardada == null:
		var m := TelaMenu.new("", 0.9)
		m.texto("SAVE_NOVO" if salvo.estado == Salvar.Estado.VERSAO_NOVA else "SAVE_RUIM", 24)
		m.botao("VOLTAR", Telas.voltar)
		Telas.abrir(m, Telas.SOBRE)

func nova() -> void:
	jornada = Jornada.nova(randi())
	lutar()

func _perguntar() -> void: # o que não tem volta pergunta, e o foco nasce no botão seguro
	var t := TelaMenu.new("", 0.9)
	t.texto("DESISTIR_CERTEZA", 24)
	t.botao("VOLTAR", Telas.voltar)
	t.botao("DESISTIR", nova)
	Telas.abrir(t, Telas.SOBRE)

func _sair() -> void:
	Opcoes.salvar()
	Som.calar() # sair com a música tocando faz o Godot avisar de objetos esquecidos
	await get_tree().create_timer(0.1).timeout
	get_tree().quit()

func lutar() -> void:
	Telas.limpar()
	Som.andamento(1.0 + 0.025 * jornada.e.luta) # a banda aperta o passo até o Cão
	_luta = Luta.new(jornada.peleja)
	_luta.mudou.connect(salvar)
	_luta.pausa.connect(pausar)
	_luta.acabou.connect(_acabou)
	Telas.abrir(_luta, Telas.FIXA)
	salvar()

func _acabou() -> void:
	if jornada.e.fase == "luta": # quem abriu o save na hora do prêmio já passou por aqui
		jornada.acabou_a_luta()
		salvar()
	if jornada.e.fase == "premio":
		premio()
	else:
		fim()

func premio() -> void:
	Som.toca("vitoria")
	var t := TelaMenu.new("PREMIO", 0.8)
	t.traduzir(t.texto("PREMIO_SUB"), {"vida": jornada.e.vida, "max": Peleja.dados.zefa.vida})
	t.rimas(jornada.e.baralho)
	t.cartas(jornada.e.ofertas, func(i): _seguir(jornada.pegar.bind(jornada.e.ofertas[i])), 0.7 if _luta.size.y < 560 else 1.0)
	t.traduzir(t.botao("CAFE", _seguir.bind(jornada.cafe)), {"n": Peleja.dados.zefa.cafe})
	t.botao("ESQUECER", func():
		var lista := TelaMenu.new("ESQUECER", 0.95)
		lista.texto("ESQUECER_SUB")
		lista.cartas(jornada.e.baralho, func(i): _seguir(jornada.esquecer.bind(i)), 0.66)
		lista.botao("VOLTAR", Telas.voltar)
		Telas.abrir(lista))
	t.lado_a_lado(2)
	Telas.abrir(t, Telas.SOBRE | Telas.FIXA)

func _seguir(escolha: Callable) -> void:
	escolha.call()
	lutar()

func fim() -> void:
	var venceu: bool = jornada.e.fase == "vitoria"
	Som.toca("vitoria" if venceu else "derrota")
	var t := TelaMenu.new("", 0.86)
	t.texto("VITORIA" if venceu else "DERROTA", 25).autowrap_mode = TextServer.AUTOWRAP_OFF # a linha quebra na rima, e não na largura
	t.traduzir(t.texto("RIMAS_FEITAS", 17), {"n": jornada.e.rimas, "t": jornada.e.turnos})
	t.botao("DE_NOVO", nova)
	t.botao("INICIO", capa)
	Telas.abrir(t, Telas.SOBRE | Telas.FIXA)

func pausar() -> void:
	var t := TelaMenu.new("PAUSA")
	t.botao("CONTINUAR", Telas.voltar)
	t.botao("OPCOES", opcoes)
	t.botao("INICIO", capa)
	Telas.abrir(t, Telas.SOBRE)

func opcoes() -> void:
	var t := TelaMenu.new("OPCOES", 1.0)
	t.barra("MUSICA", Opcoes.valores.musica, func(v): Opcoes.mudar(&"musica", v))
	t.barra("EFEITOS", Opcoes.valores.efeitos, func(v): Opcoes.mudar(&"efeitos", v))
	t.chave("CALMA", Opcoes.valores.calma, func(v): Opcoes.mudar(&"calma", v))
	t.chave("TELA_CHEIA", Opcoes.valores.tela_cheia, func(v): Opcoes.mudar(&"tela_cheia", v))
	t.botao("IDIOMA", func(): Opcoes.mudar(&"idioma", "en" if TranslationServer.get_locale() == "pt_BR" else "pt_BR"))
	t.botao("VOLTAR", Telas.voltar)
	t.tree_exiting.connect(Opcoes.salvar)
	Telas.abrir(t)

# ---- save ----

func salvar() -> void:
	var falhou := Salvar.gravar(ARQUIVO, jornada.guardar()) != OK
	if falhou and not _avisou: # nunca falhe calado: a pessoa fecha achando que salvou. Mas uma vez basta
		_luta.dizer("SAVE_FALHOU", Tema.SANGUE, 4.0)
	_avisou = falhou
