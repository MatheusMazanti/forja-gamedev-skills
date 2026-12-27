extends SceneTree
# Camadas sincronizadas (combate entra por cima da exploração) e troca de trecho no compasso.

func _tom(freq: float) -> AudioStreamWAV:
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = 22050
	var b := PackedByteArray()
	b.resize(22050 * 2)
	for i in 22050:
		b.encode_s16(i * 2, int(sin(TAU * freq * i / 22050.0) * 8000))
	w.data = b
	w.loop_mode = AudioStreamWAV.LOOP_FORWARD
	w.loop_end = 22050
	return w

func _initialize() -> void:
	var camadas := AudioStreamSynchronized.new()
	camadas.stream_count = 2
	camadas.set_sync_stream(0, _tom(220))
	camadas.set_sync_stream(1, _tom(330))
	camadas.set_sync_stream_volume(1, -60.0)
	var musica := AudioStreamInteractive.new()
	musica.clip_count = 2
	musica.set_clip_name(0, &"exploracao")
	musica.set_clip_stream(0, camadas)
	musica.set_clip_name(1, &"vitoria")
	musica.set_clip_stream(1, _tom(440))
	musica.add_transition(0, 1, AudioStreamInteractive.TRANSITION_FROM_TIME_NEXT_BAR, AudioStreamInteractive.TRANSITION_TO_TIME_START, AudioStreamInteractive.FADE_CROSS, 1.0)
	var tocador := AudioStreamPlayer.new()
	tocador.stream = musica
	root.add_child(tocador)
	await process_frame # em _initialize a árvore ainda não está ativa
	tocador.play()
	await process_frame
	camadas.set_sync_stream_volume(1, 0.0) # entrou em combate
	var ok := tocador.playing and musica.has_transition(0, 1) and is_equal_approx(camadas.get_sync_stream_volume(1), 0.0)
	var controle := tocador.get_stream_playback() as AudioStreamPlaybackInteractive
	ok = ok and controle != null
	if controle:
		controle.switch_to_clip_by_name(&"vitoria")
	print("OK" if ok else "FALHOU")
	tocador.stop()
	tocador.free()
	quit(0 if ok else 1)
