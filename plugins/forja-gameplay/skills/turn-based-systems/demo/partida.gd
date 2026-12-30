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
var lados_da_maquina: Array[String] = ["rubro"]
var mesa: Mesa
var fila: FilaDaTela
var _tarefa := -1
var _resposta := {}

func comecar(dados: Dictionary, semente: int) -> void:
	mesa = Mesa.nova(dados, semente)
	fila = FilaDaTela.new(mesa.inicio, _tocar)
	fila.receber(mesa.fatos)
	_arrumar()

func _process(dt: float) -> void:
	if fila == null:
		return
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
		fila.igualar(mesa.e.unidades)
		_arrumar()

func _lugar(casa: int) -> Vector2:
	var c := Vector2i(casa % mesa.grade.largura, casa / mesa.grade.largura)
	return camada.map_to_local(c) if camada else Vector2(c) * CASA

func _arrumar() -> void:
	for id in fila.visto:
		get_node(id).position = _lugar(fila.visto[id].em)
		get_node(id).visible = fila.visto[id].vida > 0

func _tocar(fato: Dictionary, _visto: Dictionary) -> float:
	if fato.has("casa"): # andou, ou foi empurrado
		create_tween().tween_property(get_node(fato.quem), "position", _lugar(fato.casa), 0.12)
		return 0.12
	match fato.tipo:
		"dano": # número, som e tremor entram aqui, com fato.n e fato.seguro
			create_tween().tween_property(get_node(fato.quem), "modulate", Color.WHITE, 0.3).from(Color.RED)
			return 0.3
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
