class_name FilaDaTela
extends RefCounted
## A tela toca os fatos um por um e só muda no fim de cada um. Ela nunca lê a Mesa enquanto anima: a Mesa já está no fim da jogada.

var visto: Dictionary # o que está desenhado: cópia de mesa.e.unidades
var velocidade := 1.0
var _tocar: Callable
var _itens: Array[Dictionary] = []
var _falta := 0.0

## tocar: func(fato, visto) -> float. Começa a animação e devolve quantos segundos ela dura.
func _init(unidades: Dictionary, tocar: Callable) -> void:
	_tocar = tocar
	igualar(unidades)

func ocupada() -> bool:
	return not _itens.is_empty() or _falta > 0.0

func receber(fatos: Array) -> void:
	_itens.append_array(fatos)

func quadro(dt: float) -> void:
	_falta -= dt * velocidade
	while _falta <= 0.0 and _itens: # fato sem animação dura 0 e não gasta um quadro
		_falta += _proximo()
	_falta = maxf(0.0, _falta)

func _proximo() -> float:
	var fato: Dictionary = _itens.pop_front()
	var dura: float = _tocar.call(fato, visto)
	for id in fato.muda:
		visto[id].merge(fato.muda[id], true)
	return dura

## Botão de pular: o resultado é o mesmo, sem esperar.
func pular() -> void:
	while _itens:
		_proximo()
	_falta = 0.0

## Depois de desfazer ou carregar: larga a fila e copia o estado.
func igualar(unidades: Dictionary) -> void:
	visto = unidades.duplicate(true)
	_itens.clear()
	_falta = 0.0
