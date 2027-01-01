extends SceneTree
# Jogo mínimo que o teste.gd abre em outro processo: toca uma música em laço e fecha, com ou sem parar o som antes.

func _initialize() -> void:
	await process_frame
	var mix := preload("mixagem.gd").new()
	root.add_child(mix)
	for musica: Node in [AudioStreamPlayer.new(), AudioStreamPlayer2D.new(), AudioStreamPlayer3D.new()]:
		musica.stream = preload("teste.gd").tom(200, 1.0, true)
		root.add_child(musica)
		musica.play()
	await create_timer(0.3).timeout
	# Sai logo depois de o servidor misturar: é quando ele mais demora a soltar o som, e não depende da sorte nem da velocidade da máquina.
	var antes := 0.0
	while AudioServer.get_time_since_last_mix() >= antes:
		antes = AudioServer.get_time_since_last_mix()
		await process_frame
	if "parar" in OS.get_cmdline_user_args():
		await mix.parar_tudo()
	quit()
