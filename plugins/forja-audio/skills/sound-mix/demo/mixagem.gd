# trecho: mixagem
extends Node
# Grupos de som com volume próprio, voz que abaixa a música e limite de cópias por efeito.

const GRUPOS := { &"Voz": 0.0, &"Efeitos": -6.0, &"Interface": -9.0, &"Musica": -14.0, &"Ambiente": -18.0 }
const ABAFAR_DB := -8.0
const COPIAS := 3

static var abafador: AudioEffectAmplify # um só no jogo, e separado do volume do grupo, que é do jogador
static var limitador: AudioEffectHardLimiter
var voz := AudioStreamPlayer.new()
var tocadores: Dictionary[AudioStream, AudioStreamPlayer] = {}
var transicao: Tween

func _ready() -> void:
	if not abafador: # os grupos são do jogo inteiro: se o nó nascer de novo, ele usa os que já existem
		abafador = AudioEffectAmplify.new()
		for grupo in GRUPOS:
			AudioServer.add_bus() # entra no fim e já manda para o Master
			AudioServer.set_bus_name(AudioServer.bus_count - 1, grupo)
			volume_do_jogador(grupo, 1.0)
		AudioServer.add_bus_effect(AudioServer.get_bus_index(&"Musica"), abafador)
		AudioServer.add_bus_effect(0, AudioEffectHardLimiter.new()) # último recurso contra distorção
		limitador = AudioServer.get_bus_effect(0, AudioServer.get_bus_effect_count(0) - 1)
	abafador.volume_db = 0.0 # a troca de cena pode ter cortado uma fala no meio
	voz.bus = &"Voz"
	voz.finished.connect(abafar.bind(0.0, 0.5))
	add_child(voz)

## Valor de 0 a 1 do menu de opções. Ligado direto nos decibéis, metade do controle ficaria muda.
func volume_do_jogador(grupo: StringName, valor: float) -> void:
	AudioServer.set_bus_volume_db(AudioServer.get_bus_index(grupo), GRUPOS[grupo] + linear_to_db(valor))

## O jogo inteiro, em dB: é a diferença que volume.py --jogo mostra. Entra antes do limitador; o volume do Master vem depois dele, e distorce.
func volume_do_jogo(db: float) -> void:
	limitador.pre_gain_db = db

## Antes de sair: `await Mixagem.parar_tudo()`, e então `get_tree().quit()`. Sair com som tocando acusa vazamento de memória.
func parar_tudo() -> void:
	for tipo: String in ["AudioStreamPlayer", "AudioStreamPlayer2D", "AudioStreamPlayer3D"]:
		for tocador in get_tree().root.find_children("*", tipo, true, false):
			tocador.call(&"stop")
	for i in 4: # em partes: se o computador trava, o servidor de som ainda precisa de até 0,1 s depois disso para soltar cada um
		await get_tree().create_timer(0.05, true, false, true).timeout

func falar(fala: AudioStream) -> void:
	voz.stream = fala
	voz.play()
	abafar(ABAFAR_DB, 0.1)

func abafar(db: float, segundos: float) -> void:
	if transicao:
		transicao.kill() # uma fala nova interrompe a volta da música
	transicao = create_tween()
	transicao.tween_property(abafador, "volume_db", db, segundos)

## Um tocador por som: passou do limite, a engine corta a cópia mais antiga.
## Efeito com várias gravações entra como um AudioStreamRandomizer, para o limite valer para todas juntas.
func efeito(som: AudioStream) -> void:
	if som not in tocadores:
		var t := AudioStreamPlayer.new()
		t.stream = som
		t.bus = &"Efeitos"
		t.max_polyphony = COPIAS
		add_child(t)
		tocadores[som] = t
	tocadores[som].play()
# fim: mixagem
