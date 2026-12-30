# trecho: partida
extends Node2D
## Liga as regras à tela. Só este nó chama mesa.fazer(). Cada boneco é um Node2D filho, com o id no nome.
# fim: partida

# Só para a bancada, que roda sem importar o projeto: no seu, os três class_name já bastam.
const Mesa := preload("res://demo/mesa.gd")
const FilaDaTela := preload("res://demo/fila_da_tela.gd")
const Maquina := preload("res://demo/maquina.gd")

# trecho: partida

signal recusou(motivo: String) # "longe", "energia", "visao"...: a tela explica
signal acabou(lado: String)

const CASA := 64.0
@export var camada: TileMapLayer # o mapa desenhado; sem ele, quadrados de CASA pixels
@export var velocidade := 1.0 # 3 no botão de acelerar
var lados_da_maquina: Array[String] = ["rubro"]
var mesa: Mesa
var fila: FilaDaTela
var _tarefa := -1
var _resposta := {}
var _tweens := {} # um por boneco e propriedade

func comecar(dados: Dictionary, semente: int) -> void:
	mesa = Mesa.nova(dados, semente)
	fila = FilaDaTela.new(mesa.inicio, _tocar)
	fila.receber(mesa.fatos)
	_arrumar()

func _process(dt: float) -> void:
	if fila == null:
		return
	fila.velocidade = velocidade
	fila.quadro(dt)
	if fila.ocupada(): # a próxima jogada só sai depois da animação da anterior
		return
	if mesa.e.fim != "":
		fila = null
		acabou.emit(mesa.e.fim)
	elif mesa.lado_da_vez() in lados_da_maquina:
		if _tarefa < 0: # em outra linha de execução, porque pensar passa de um quadro; e em uma cópia, porque a tela ainda chama prever()
			var copia = mesa.copia()
			_tarefa = WorkerThreadPool.add_task(func() -> void: _resposta = Maquina.pensar(copia))
		elif WorkerThreadPool.is_task_completed(_tarefa):
			_largar()
			fila.receber(mesa.fazer(_resposta).fatos)

## O clique vira comando. Para acender as casas, use mesa.destinos(u).casas; para mostrar o golpe antes, mesa.prever(cmd).
func pedir(cmd: Dictionary) -> void:
	if fila == null or fila.ocupada() or mesa.lado_da_vez() in lados_da_maquina:
		return
	var r := mesa.fazer(cmd)
	fila.receber(r.fatos)
	if not r.ok:
		recusou.emit(r.motivo)

func desfazer() -> void:
	if fila and not fila.ocupada() and mesa.pode_desfazer():
		mesa.desfazer()
		fila.igualar(mesa.e)
		_arrumar()

func pular() -> void: # o resultado é o mesmo, sem esperar
	if fila:
		fila.pular()
		_arrumar()

func _lugar(casa: int) -> Vector2:
	@warning_ignore("integer_division") # a linha é a parte inteira
	var c := Vector2i(casa % mesa.grade.largura, casa / mesa.grade.largura)
	return camada.map_to_local(c) if camada else Vector2(c) * CASA

func _arrumar() -> void:
	for t: Tween in _tweens.values(): # senão, depois de pular ou desfazer, a animação velha ainda leva o boneco embora
		t.kill()
	_tweens.clear()
	for id in fila.visto:
		var n: Node2D = get_node(id)
		if mesa.grade != null: # em jogo de cartas, o lugar de cada um é o da sua cena
			n.position = _lugar(fila.visto[id].em)
		n.modulate = Color.WHITE
		n.visible = fila.visto[id].vida > 0

func _animar(id: String, propriedade: String, ate: Variant, segundos: float) -> float:
	if _tweens.has(id + propriedade):
		_tweens[id + propriedade].kill()
	var t := create_tween()
	t.tween_property(get_node(id), propriedade, ate, segundos / velocidade)
	_tweens[id + propriedade] = t
	return segundos

func _tocar(fato: Dictionary, _visto: Dictionary) -> float:
	if fato.has("casa"): # andou, ou foi empurrado
		return _animar(fato.quem, "position", _lugar(fato.casa), 0.12)
	match fato.tipo:
		"dano": # número, som e tremor entram aqui, com fato.n e fato.seguro
			get_node(fato.quem).modulate = Color.RED
			return _animar(fato.quem, "modulate", Color.WHITE, 0.3)
		"caiu":
			get_node(fato.quem).hide()
	return 0.0

func _largar() -> void:
	WorkerThreadPool.wait_for_task_completion(_tarefa)
	_tarefa = -1

func _exit_tree() -> void: # trocar de cena com a máquina pensando
	if _tarefa >= 0:
		_largar()
# fim: partida
