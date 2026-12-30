extends Node
## A cola: abre o jogo, liga regra, telas e save.

const ARQUIVO := "user://peleja.save"
var jornada: Jornada

func _ready() -> void:
	Tema.usar()
	get_tree().root.size_changed.connect(_escala)
	_escala()
	Opcoes.aplicar = {
		&"idioma": func(v): TranslationServer.set_locale(v if v else "pt_BR" if OS.get_locale_language() == "pt" else "en"),
		&"tela_cheia": func(v): get_window().mode = Window.MODE_FULLSCREEN if v else Window.MODE_WINDOWED,
	}
	Opcoes.carregar()
	nova()

## 1 unidade é 1 pixel em 1280x720. No celular deitado sobram 440 unidades de altura, para a letra não sumir.
func _escala() -> void:
	var tela := Vector2(get_window().size)
	var cabe := minf(tela.x / 1280, tela.y / 720)
	var densidade := DisplayServer.screen_get_scale(get_window().current_screen)
	get_window().content_scale_factor = minf(maxf(cabe, densidade), minf(tela.x / 850, tela.y / 440))

func nova() -> void:
	jornada = Jornada.nova(randi())
	lutar()

func lutar() -> void:
	Telas.limpar()
	var luta := Luta.new(jornada.peleja)
	Telas.abrir(luta, Telas.FIXA)
	luta.acabou.connect(func():
		jornada.acabou_a_luta()
		if jornada.e.fase == "premio":
			jornada.pegar(jornada.e.ofertas[0])
			lutar()
		else:
			nova())
