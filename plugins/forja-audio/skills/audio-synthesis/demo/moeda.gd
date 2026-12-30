# trecho: moeda
extends AudioStreamPlayer
# Som com nota: cada disparo seguido sobe um degrau da escala, e a pausa recomeça. Som sem nota usa AudioStreamRandomizer.

@export var degraus: Array[AudioStream] # moeda_1.wav, moeda_2.wav..., de gerar_som.py moeda --variacoes 6
@export var pausa := 1.1 # segundos
var degrau := 0
var ultima := -INF

func _ready() -> void:
	stream = AudioStreamPolyphonic.new() # uma moeda não corta a cauda da anterior
	play()

func tocar(agora: float) -> void: # agora: o relógio do jogo, em segundos
	degrau = mini(degrau + 1, degraus.size() - 1) if agora - ultima < pausa else 0
	ultima = agora
	(get_stream_playback() as AudioStreamPlaybackPolyphonic).play_stream(degraus[degrau])
# fim: moeda
