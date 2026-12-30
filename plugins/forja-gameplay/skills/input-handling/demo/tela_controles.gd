extends Control
## O que a tela de controles precisa para trocar uma tecla. As linhas e os botões você desenha.

const Controles := preload("res://demo/controles.gd") # só para o teste, que roda sem importar o projeto: no jogo, o class_name já basta

# trecho: tela
var esperando := &"" # ação em que o jogador clicou para trocar a tecla; vazio quando não há troca em curso
var aviso := "" # texto da tela

func _input(evento: InputEvent) -> void:
	if esperando == &"" or not evento.is_pressed():
		return
	aviso = "" # senão a recusa anterior continua na tela depois da tecla aceita
	get_viewport().set_input_as_handled() # senão Espaço também aperta o botão que está com o foco
	if evento is InputEventKey and evento.physical_keycode == KEY_ESCAPE:
		esperando = &"" # desistiu
	elif Controles.conflito(esperando, evento) != &"":
		aviso = "Já usado em: %s" % Controles.conflito(esperando, evento)
	elif Controles.remapear(esperando, evento):
		Controles.salvar()
		esperando = &""
# fim: tela
