extends SceneTree
# mede: tempo
# Carrega cinco idiomas em PO e troca entre eles com a tela aberta: plural, ordem, números, direção, fonte e pseudolocalização.

const Idiomas := preload("res://demo/idiomas.gd")
const Placar := preload("res://demo/placar.gd")
var falhas: Array[String] = []

func confere(ok: bool, caso: String, detalhe := "") -> void:
	if not ok:
		falhas.append("%s (%s)" % [caso, detalhe])

func _initialize() -> void:
	await process_frame
	root.size = Vector2i(800, 600)
	for idioma in ["pt_BR", "en", "ru", "ar", "ja"]:
		TranslationServer.add_translation(load("res://demo/textos/%s.po" % idioma))
	testar_inicial()
	testar_textos()
	await testar_tela()
	testar_fonte()
	testar_pseudo()
	for f in falhas:
		print("FALHOU: ", f)
	print("OK" if falhas.is_empty() else "%d falha(s)" % falhas.size())
	quit(0 if falhas.is_empty() else 1)

func testar_inicial() -> void:
	var saiu := [Idiomas.inicial("", "pt_PT"), Idiomas.inicial("", "ar_EG"), Idiomas.inicial("ja", "pt_BR"), Idiomas.inicial("klingon", "ru_RU"), Idiomas.inicial("", "ko_KR")]
	confere(saiu == ["pt_BR", "ar", "ja", "ru", "en"], "o idioma inicial saiu errado", str(saiu))
	var chines := Translation.new()
	chines.locale = "zh_CN"
	chines.add_message("JOGAR", "开始游戏")
	TranslationServer.add_translation(chines)
	TranslationServer.set_locale("zh_TW")
	confere(TranslationServer.translate("JOGAR") == "开始游戏", "o Godot parou de misturar as escritas do chinês: atualize o texto")
	confere(Idiomas.inicial("", "zh_TW") == "en" and Idiomas.inicial("", "zh_CN") == "zh_CN", "quem lê chinês tradicional recebeu o simplificado", Idiomas.inicial("", "zh_TW"))
	TranslationServer.remove_translation(chines)
	var outras: Array[Translation] = []
	for idioma in ["en_US", "pt_PT", "en_GB"]:
		var t := Translation.new()
		t.locale = idioma
		outras.append(t)
		TranslationServer.add_translation(t)
	saiu = ["pt_AO", "pt", "en_AU", "en_US"].map(func(s): return Idiomas.inicial("", s))
	confere(saiu == ["pt_PT", "pt_BR", "en_GB", "en_US"], "quem é de Angola recebeu o português do Brasil, com o de Portugal no jogo", str(saiu))
	outras.map(TranslationServer.remove_translation)

func contar(idioma: String, ns: Array) -> Array:
	TranslationServer.set_locale(idioma)
	return ns.map(func(n): return Idiomas.contar("MOEDAS", n))

func testar_textos() -> void:
	confere(contar("pt_BR", [0, 1, 2, 1234567]) == ["Nenhuma moeda", "1 moeda", "2 moedas", "1.234.567 moedas"], "plural errado em português", str(contar("pt_BR", [0, 1, 2, 1234567])))
	confere(TranslationServer.translate_plural("MOEDAS", "MOEDAS", 0) == "{n} moeda", "o zero em português mudou de forma: atualize o texto")
	confere(contar("ru", [1, 3, 5, 21, 11, 1000]) == ["1 монета", "3 монеты", "5 монет", "21 монета", "11 монет", "1\u00a0000 монет"], "plural errado em russo", str(contar("ru", [1, 3, 5, 21, 11, 1000])))
	confere(contar("ar", [0, 1, 2, 3, 11, 100]) == ["لا عملات", "عملة واحدة", "عملتان", "3 عملات", "11 عملة", "100 عملة"], "plural errado em árabe", str(contar("ar", [0, 1, 2, 3, 11, 100])))
	confere(contar("ja", [1, 5]) == ["コイン1枚", "コイン5枚"], "plural errado em japonês", str(contar("ja", [1, 5])))
	TranslationServer.set_locale("ru")
	confere(TranslationServer.translate("ACHOU").format({quem = "Lia", item = "ключ"}) == "ключ: нашёл Lia", "a ordem das variáveis ficou presa")
	TranslationServer.set_locale("pt_BR")
	confere([Idiomas.numero(-1234.5, 2), Idiomas.numero(999), Idiomas.numero(0.5, 1), Idiomas.numero(-1000)] == ["-1.234,50", "999", "0,5", "-1.000"], "número errado", str([Idiomas.numero(-1234.5, 2), Idiomas.numero(999), Idiomas.numero(0.5, 1), Idiomas.numero(-1000)]))
	var dia := {day = 5, month = 12, year = 2026}
	var datas := []
	for idioma in ["pt_BR", "en", "ja"]:
		TranslationServer.set_locale(idioma)
		datas.append(Idiomas.data(dia))
	confere(datas == ["05/12/2026", "12/05/2026", "2026/12/05"], "a data não seguiu o idioma", str(datas))

func testar_tela() -> void:
	var fila := HBoxContainer.new()
	fila.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	root.add_child(fila)
	var fixo := Label.new() # a chave no campo de texto: o Godot traduz e troca sozinho
	fixo.text = "JOGAR"
	var pronto := Label.new() # traduzido uma vez, em código: fica para trás
	TranslationServer.set_locale("pt_BR")
	pronto.text = tr("JOGAR")
	var placar := Placar.new()
	for no: Control in [fixo, pronto, placar]:
		fila.add_child(no)
	placar.moedas = 21
	var joystick := Control.new() # controle de toque do polegar esquerdo
	joystick.position = Vector2(20, 500)
	joystick.size = Vector2(100, 100)
	root.add_child(joystick)
	await process_frame
	confere(placar.text == "21 moedas" and fixo.position.x < placar.position.x, "a tela não montou em português", placar.text)
	TranslationServer.set_locale("ru")
	await process_frame
	confere(placar.text == "21 монета", "o texto montado em código não seguiu a troca de idioma", placar.text)
	confere(fixo.get_total_character_count() == "Играть".length() and pronto.text == "Jogar", "o Godot passou a refazer texto traduzido em código: atualize o texto", "%d, %s" % [fixo.get_total_character_count(), pronto.text])
	TranslationServer.set_locale("ar")
	await process_frame
	await process_frame
	confere(fila.is_layout_rtl() and fixo.position.x > placar.position.x, "o árabe não espelhou a tela", "%s e %s" % [fixo.position, placar.position])
	confere(joystick.get_global_rect().position.x > 400, "o Godot parou de espelhar posição fixa: atualize o texto", str(joystick.get_global_rect()))
	joystick.layout_direction = Control.LAYOUT_DIRECTION_LTR
	root.propagate_notification(Node.NOTIFICATION_TRANSLATION_CHANGED)
	await process_frame
	print("joystick em árabe, com layout_direction LTR: ", joystick.get_global_rect())
	fila.free()
	joystick.free()

func testar_fonte() -> void:
	var fonte: FontFile = ThemeDB.fallback_font.duplicate()
	var faltam := Idiomas.sem_desenho(fonte, load("res://demo/textos/ja.po"))
	confere(faltam.contains("コ") and faltam.contains("枚") and not faltam.contains("{"), "não achou a letra sem desenho", faltam)
	confere(Idiomas.sem_desenho(fonte, load("res://demo/textos/pt_BR.po")) == "", "acusou letra que a fonte tem", Idiomas.sem_desenho(fonte, load("res://demo/textos/pt_BR.po")))
	confere(fonte.allow_system_fallback, "a fonte de fábrica deixou de pedir letras ao sistema: atualize o texto")

func testar_pseudo() -> void:
	TranslationServer.set_locale("pt_BR")
	TranslationServer.pseudolocalization_enabled = true
	var frase := String(TranslationServer.translate("ACHOU")).format({quem = "Lia", item = "chave"})
	print("pseudolocalização do Godot: ", frase, " | ", TranslationServer.translate_plural("MOEDAS", "MOEDAS", 2))
	confere(not frase.contains("Lia") and TranslationServer.translate_plural("MOEDAS", "MOEDAS", 2) == "{n} moedas", "a pseudolocalização do Godot passou a respeitar {nome}, ou a cobrir o plural: atualize o texto", frase)
	TranslationServer.pseudolocalization_enabled = false
