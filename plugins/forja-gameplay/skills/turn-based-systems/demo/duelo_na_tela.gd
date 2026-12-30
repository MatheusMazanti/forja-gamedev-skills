# trecho: tela
extends Control
## Liga o Duelo à tela. Toca um fato por vez e desenha "visto", o estado daquele instante: duelo.e já está no fim da jogada.
# fim: tela
const Duelo := preload("res://demo/duelo.gd") # só na bancada: no seu projeto, o class_name basta
# trecho: tela
signal tocou(fato: Dictionary) # som, número e tremor entram aqui
signal acabou(quem: String) # quem venceu: "heroi" ou "monstro"

const TEMPO := {"jogou": 0.15, "agiu": 0.35, "dano": 0.3, "comprou": 0.06} # segundos por fato; o resto muda na hora. Ponto de partida
@export var intencao: Label # em cima do inimigo
@export var mao: Container
@export var passar: Button

var duelo: Duelo
var visto := {}
var _falta := 0.0

func comecar(novo_duelo: Duelo) -> void:
	duelo = novo_duelo
	if not passar.pressed.is_connected(_ao_passar):
		passar.pressed.connect(_ao_passar)

func _process(dt: float) -> void:
	if duelo == null or get_tree().paused: # a pilha de telas da game-ui deixa a mesa em PROCESS_MODE_ALWAYS: sem isto, o golpe final cairia com a pausa aberta
		return
	_falta -= dt
	while _falta <= 0.0 and duelo.fatos:
		var fato: Dictionary = duelo.fatos.pop_front()
		visto = fato.e
		_falta += TEMPO.get(fato.tipo, 0.0)
		_desenhar()
		tocou.emit(fato)
	_falta = maxf(0.0, _falta)
	passar.disabled = ocupada()
	if not ocupada() and duelo.e.fim != "":
		var quem: String = duelo.e.fim
		duelo = null
		acabou.emit(quem)

func ocupada() -> bool: # enquanto conta, não aceita clique
	return _falta > 0.0 or not duelo.fatos.is_empty()

func _ao_passar() -> void:
	if duelo and not ocupada():
		duelo.passar()

func _ao_jogar(n: int) -> void:
	if duelo and not ocupada():
		duelo.jogar(n) # devolve o motivo da recusa: mostre se não for ""

func _desenhar() -> void:
	var agora := Duelo.new(duelo.dados, visto)
	intencao.text = dizer(agora.anuncio())
	for velha in mao.get_children():
		mao.remove_child(velha)
		velha.queue_free()
	for n: int in visto.mao:
		var carta := Button.new()
		carta.text = "%s (%d)" % [visto.cartas[n], agora.carta(n).custo]
		carta.disabled = agora.pode(n) != ""
		carta.pressed.connect(_ao_jogar.bind(n))
		mao.add_child(carta)

## "9", "4 x3", "9 (perde 4)", "se prepara". Vazio enquanto ele age.
static func dizer(a: Dictionary) -> String:
	if a.is_empty():
		return ""
	var golpes: Array = a.golpes
	if golpes.is_empty():
		return "se prepara (perde %d)" % a.perde if a.perde > 0 else "se prepara"
	var soma: int = golpes.reduce(func(x: int, y: int) -> int: return x + y)
	var numero := " + ".join(golpes)
	if golpes.count(golpes[0]) == golpes.size():
		numero = "%d x%d" % [golpes[0], golpes.size()] if golpes.size() > 1 else str(soma)
	if a.cai:
		return numero + " (mata)"
	return numero if a.perde == soma else "%s (perde %d)" % [numero, a.perde]
# fim: tela
