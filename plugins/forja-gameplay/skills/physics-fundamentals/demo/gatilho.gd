# trecho: gatilho
class_name Gatilho
extends Area3D
## Avisa uma vez por entrada de verdade, e a saída só de quem entrou. Quem treme na borda, ou some por um instante, não entra de novo.

signal entrou(corpo: Node3D)
signal saiu(corpo: Node3D)
@export var uma_vez := false # moeda, porta, conversa
@export var folga := 0.2 # s do lado de fora até a saída valer
var _dentro := {} # corpo -> segundos que faltam para sair; INF para quem está dentro
var _usado := false

func _ready() -> void:
	body_entered.connect(_ao_entrar)
	body_exited.connect(_ao_sair)

func _ao_entrar(corpo: Node3D) -> void:
	var novo := not _dentro.has(corpo)
	if novo and _usado: # dois corpos no mesmo passo: o segundo chega antes de qualquer queue_free() valer. Não entrou, e por isso não sai
		return
	_dentro[corpo] = INF
	if novo:
		_usado = uma_vez
		entrou.emit(corpo)

func _ao_sair(corpo: Node3D) -> void:
	if _dentro.has(corpo):
		_dentro[corpo] = folga

func _physics_process(dt: float) -> void:
	for corpo in _dentro.keys():
		_dentro[corpo] -= dt
		if _dentro[corpo] <= 0.0:
			_dentro.erase(corpo)
			if is_instance_valid(corpo): # quem foi apagado lá dentro também sai
				saiu.emit(corpo)
# fim: gatilho
