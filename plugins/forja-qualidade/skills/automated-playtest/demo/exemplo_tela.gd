# trecho: exemplo
extends Node
# testes/tela.gd: abre o jogo, aperta JOGAR e fotografa. Abra com o rodar.gd de godot-workflow.
const Dedos := preload("dedos.gd")

func testar() -> void:
	RenderingServer.render_loop_enabled = false # só desenha na hora da foto
	var arvore := get_tree()
	arvore.root.size = Vector2i(1280, 720) # com --headless, a janela nasce com 64x64
	var dedos := Dedos.new(arvore.root)
	arvore.change_scene_to_file("res://principal.tscn")
	await arvore.create_timer(0.5).timeout
	await dedos.foto("res://capturas/1-titulo.png")
	await dedos.clicar(dedos.botao("JOGAR"))
	await arvore.create_timer(0.5).timeout
	if arvore.current_scene.get("fase") != 1: # o que o jogo diz, e não o que a tela mostra
		push_error("JOGAR não abriu a fase 1")
	arvore.root.size = Vector2i(844, 390) # celular deitado
	await dedos.tocar(dedos.botao("PAUSA"))
	await dedos.foto("res://capturas/2-pausa-celular.png")
# fim: exemplo
