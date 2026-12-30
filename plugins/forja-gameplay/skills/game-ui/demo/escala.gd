# trecho: escala
class_name Escala
extends RefCounted
# Quantos pixels vale uma unidade da interface. Com isso, "botão de 48" tem 48 dp no celular e continua proporcional no monitor.

static func unidade(tela: Vector2, densidade := 1.0, opcao := 1.0) -> float:
	var maior := maxf(tela.x, tela.y)
	var menor := minf(tela.x, tela.y)
	var cabe := minf(maior / 1280.0, menor / 720.0) # no monitor, o desenho de 1280x720 cresce até encostar
	return minf(maxf(cabe, densidade) * opcao, menor / 360.0) # nunca menos de 360 unidades no lado curto: a opção "interface grande" não pode expulsar botões

# Chame no _ready() do autoload e a cada get_tree().root.size_changed.
static func aplicar(janela: Window, opcao := 1.0) -> void:
	janela.content_scale_mode = Window.CONTENT_SCALE_MODE_DISABLED
	janela.content_scale_factor = unidade(Vector2(janela.size), DisplayServer.screen_get_scale(janela.current_screen), opcao)
# fim: escala
