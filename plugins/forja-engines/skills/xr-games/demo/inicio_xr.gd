# trecho: inicio
extends Node
## Autoload ou nó na cena principal. Sem headset, o jogo segue na tela comum, com sem_aparelho para você ligar a câmera de mesa.

signal sem_aparelho
signal recentrar  ## a pessoa segurou o botão de recentrar: reponha a altura e os painéis

@export var taxa_alvo := 90.0  ## a maior taxa que o SEU jogo sustenta
var xr: OpenXRInterface
var _pausei := false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	xr = XRServer.find_interface("OpenXR") as OpenXRInterface
	if not xr or not xr.is_initialized():
		sem_aparelho.emit.call_deferred()
		return
	var tela := get_viewport()
	tela.use_xr = true
	DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)  # quem dá o ritmo é o aparelho
	if RenderingServer.get_rendering_device():
		tela.vrs_mode = Viewport.VRS_XR  # sem isto, o foveation do projeto não vale no Mobile nem no Forward+
	xr.session_begun.connect(_ao_comecar)
	xr.session_visible.connect(perder_foco)
	xr.session_focussed.connect(voltar_foco)
	xr.pose_recentered.connect(func() -> void: recentrar.emit())


## Menu do sistema aberto, ou aparelho fora da cabeça.
func perder_foco() -> void:
	_pausei = _pausei or not get_tree().paused
	get_tree().paused = true


## Só desfaz a pausa que é daqui: quem abriu o menu do sistema com o jogo pausado volta para o jogo pausado.
func voltar_foco() -> void:
	if _pausei:
		get_tree().paused = false
	_pausei = false


func _ao_comecar() -> void:
	var taxa := escolher_taxa(xr.get_available_display_refresh_rates(), xr.get_display_refresh_rate())
	if taxa > 0.0:
		xr.set_display_refresh_rate(taxa)
		Engine.physics_ticks_per_second = roundi(taxa)  # a 60, o que a mão empurra treme em um aparelho de 72 ou 90


## A maior oferta que não passa do alvo. Sem lista, fica a que o aparelho já usa; 0 é "ele não diz".
func escolher_taxa(ofertas: Array, atual: float) -> float:
	var cabem := ofertas.filter(func(x: float) -> bool: return x <= taxa_alvo + 0.5)
	return atual if ofertas.is_empty() else ofertas.min() if cabem.is_empty() else cabem.max()
# fim: inicio
