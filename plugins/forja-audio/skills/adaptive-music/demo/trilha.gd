# trecho: trilha
extends AudioStreamPlayer
# Trilha adaptativa: camadas que entram com a tensão, combate no compasso e vitória que devolve a música.

enum Trecho { EXPLORACAO, COMBATE, VITORIA }

var camadas := AudioStreamSynchronized.new()
var destino := Trecho.EXPLORACAO
var pedido := Trecho.EXPLORACAO
var calma := 6.0 # segundos seguidos sem perigo antes de a música voltar à exploração
var sem_perigo := 0.0

func montar(base: AudioStream, perigo: AudioStream, combate: AudioStream, vitoria: AudioStream) -> void:
	for faixa in [base, combate]:
		if not faixa.get("bpm"): # WAV não tem esse campo, e a engine não avisa
			push_warning("Trilha sem BPM: a troca vai cortar na hora, fora do compasso.")
	camadas.stream_count = 2
	camadas.set_sync_stream(0, base)
	camadas.set_sync_stream(1, perigo)
	camadas.set_sync_stream_volume(1, -60.0) # toca muda desde o início, já sincronizada
	var musica := AudioStreamInteractive.new()
	musica.clip_count = 3
	musica.set_clip_stream(Trecho.EXPLORACAO, camadas)
	musica.set_clip_stream(Trecho.COMBATE, combate)
	musica.set_clip_stream(Trecho.VITORIA, vitoria)
	# Uma regra para todos: espera o compasso, começa o próximo do início e some com o anterior em 1 batida.
	musica.add_transition(AudioStreamInteractive.CLIP_ANY, AudioStreamInteractive.CLIP_ANY,
		AudioStreamInteractive.TRANSITION_FROM_TIME_NEXT_BAR, AudioStreamInteractive.TRANSITION_TO_TIME_START,
		AudioStreamInteractive.FADE_AUTOMATIC, 1.0)
	# Sem esta linha, o jogo fica mudo quando a vitória acaba. O destino padrão é o trecho 0, a exploração.
	musica.set_clip_auto_advance(Trecho.VITORIA, AudioStreamInteractive.AUTO_ADVANCE_ENABLED)
	stream = musica
	play()

# Pode ser chamada em todo quadro, com o estado atual do jogo.
func ir_para(trecho: Trecho) -> void:
	pedido = Trecho.EXPLORACAO if trecho == Trecho.VITORIA else trecho
	if trecho != Trecho.EXPLORACAO:
		sem_perigo = 0.0
	elif destino == Trecho.COMBATE and sem_perigo < calma: # sem esta espera, entrar e sair do combate vira sirene
		return
	var controle := get_stream_playback() as AudioStreamPlaybackInteractive
	if trecho == destino or trecho == controle.get_current_clip_index(): # pedir o trecho que já toca emudece a música
		return
	destino = Trecho.EXPLORACAO if trecho == Trecho.VITORIA else trecho
	controle.switch_to_clip(trecho)

func _process(delta: float) -> void:
	sem_perigo += delta
	if stream:
		ir_para(pedido) # a volta que ficou esperando a calma

func ajustar_tensao(tensao: float) -> void: # 0 a 1
	camadas.set_sync_stream_volume(1, linear_to_db(tensao))
# fim: trilha

# trecho: revezar
# Duas camadas que se revezam, como dia e noite: x anda de 0 (só a que sai) a 1 (só a que entra).
static func revezar(musica: AudioStreamSynchronized, sai: int, entra: int, x: float) -> void:
	musica.set_sync_stream_volume(sai, linear_to_db(cos(x * PI / 2.0))) # com 1 - x e x, a música cairia 3 dB no meio
	musica.set_sync_stream_volume(entra, linear_to_db(sin(x * PI / 2.0)))
# fim: revezar
