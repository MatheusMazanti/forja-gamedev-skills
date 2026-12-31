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
	if "parar" in OS.get_cmdline_user_args():
		await mix.parar_tudo()
	quit()
