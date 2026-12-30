# trecho: placar
extends Label
# Texto montado em código se refaz na troca de idioma. Texto fixo não precisa disto: ponha a chave em "text" e o Godot traduz sozinho.
# fim: placar
const Idiomas := preload("res://demo/idiomas.gd") # só para o teste, que roda sem importar o projeto: no jogo, o class_name já basta
# trecho: placar

var moedas := 0:
	set(valor):
		moedas = valor
		_escrever()

func _ready() -> void:
	auto_translate_mode = AUTO_TRANSLATE_MODE_DISABLED # o texto já vem traduzido; sem isto, um jogador chamado "JOGAR" muda de nome
	_escrever()

func _notification(o_que: int) -> void:
	if o_que == NOTIFICATION_TRANSLATION_CHANGED and is_node_ready():
		_escrever()

func _escrever() -> void:
	text = Idiomas.contar("MOEDAS", moedas)
# fim: placar
