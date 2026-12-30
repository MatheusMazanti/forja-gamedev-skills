# trecho: trilha
extends AudioStreamPlayer
# Trilha adaptativa: camadas que entram com a tensão, combate no compasso e vitória que devolve a música.

enum Trecho { EXPLORACAO, COMBATE, VITORIA }

var camadas := AudioStreamSynchronized.new()
var destino := Trecho.EXPLORACAO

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
	# Sem estas duas linhas, o jogo fica mudo quando a vitória acaba.
	musica.set_clip_auto_advance(Trecho.VITORIA, AudioStreamInteractive.AUTO_ADVANCE_ENABLED)
	musica.set_clip_auto_advance_next_clip(Trecho.VITORIA, Trecho.EXPLORACAO)
	stream = musica
	play()

# Pode ser chamada em todo quadro, com o estado atual do jogo.
func ir_para(trecho: Trecho) -> void:
	var controle := get_stream_playback() as AudioStreamPlaybackInteractive
	if trecho == destino or trecho == controle.get_current_clip_index(): # pedir o trecho que já toca emudece a música
		return
	destino = Trecho.EXPLORACAO if trecho == Trecho.VITORIA else trecho
	controle.switch_to_clip(trecho)

func ajustar_tensao(tensao: float) -> void: # 0 a 1
	camadas.set_sync_stream_volume(1, linear_to_db(maxf(tensao, 0.001)))
# fim: trilha
