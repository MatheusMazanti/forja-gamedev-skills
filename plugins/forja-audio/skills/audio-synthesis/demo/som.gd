# trecho: som
extends Node
## Autoload "Som": calcula os efeitos e a música ao abrir o jogo, em outra linha de execução. Nenhum arquivo de áudio.

const Sintese := preload("sintese.gd")
const PASSO := 60.0 / 104.0 / 4.0 # uma semicolcheia a 104 BPM, em segundos

var sons: Dictionary[StringName, AudioStreamWAV] = {}
var efeitos := AudioStreamPlayer.new()
var musica := AudioStreamPlayer.new()
var tarefa := -1

func _ready() -> void:
	efeitos.stream = AudioStreamPolyphonic.new() # um tocador só, e um som não corta o outro
	efeitos.bus = &"Efeitos" # os grupos são da skill sound-mix; sem eles, sai no Master
	musica.bus = &"Musica"
	add_child(efeitos)
	add_child(musica)
	efeitos.play()
	tarefa = WorkerThreadPool.add_task(_compor)

func _exit_tree() -> void: # sair no meio da conta, sem esperar, deixa a tarefa mexendo em um nó que já morreu
	if tarefa >= 0:
		WorkerThreadPool.wait_for_task_completion(tarefa)

## altura: 1 é a original. Sem nota, sorteie de 0,95 a 1,05; com nota, pow(2.0, semitons / 12.0).
func toca(nome: StringName, altura := 1.0, volume_db := 0.0) -> void:
	if nome in sons: # no primeiro segundo, o som ainda está sendo calculado
		(efeitos.get_stream_playback() as AudioStreamPlaybackPolyphonic).play_stream(sons[nome], 0.0, volume_db, altura)

## Fora da linha principal: só faz conta. Quem mexe em nó é _entregar(), que roda na principal.
func _compor() -> void:
	var acaso := RandomNumberGenerator.new() # um só desta tarefa: o randf() global é dividido com o jogo
	acaso.seed = 7
	_entregar.call_deferred({
		&"golpe": Sintese.onda(Sintese.somar([[Sintese.ruido(0.2, 3200, 220, acaso), 0.9, 0.0], [Sintese.tom(0.24, 150, 48), 1.2, 0.0]])),
		&"papel": Sintese.onda(Sintese.ruido(0.09, 6500, 2500, acaso)),
		&"viola": Sintese.onda(Sintese.somar([[Sintese.corda(440.0, 1.0, acaso), 0.8, 0.0], [Sintese.corda(882.6, 0.8, acaso), 0.4, 0.012]])), # corda em par: a segunda, uma oitava acima e um fio fora
	} as Dictionary[StringName, AudioStreamWAV], Sintese.onda(_compor_musica(acaso), true))

func _compor_musica(acaso: RandomNumberGenerator) -> PackedFloat32Array:
	var mix := PackedFloat32Array()
	mix.resize(int(64 * PASSO * Sintese.TAXA)) # quatro compassos inteiros
	var bumbo := Sintese.tom(0.3, 105, 46)
	var cordas: Dictionary[int, PackedFloat32Array] = {} # cada nota se calcula uma vez
	for p in 64:
		if p % 8 in [0, 3]:
			Sintese.por(mix, bumbo, 0.8, p * PASSO)
		if p % 8 in [0, 2, 3, 5, 6]:
			var nota: int = 57 + [0, 0, -4, -2][p / 16] + [0, 7, 12, 7, 16][p % 5] # lá, lá, fá e sol
			if nota not in cordas:
				cordas[nota] = Sintese.corda(440.0 * pow(2.0, (nota - 69) / 12.0), 0.9, acaso)
			Sintese.por(mix, cordas[nota], 0.4, p * PASSO)
	return mix

func _entregar(prontos: Dictionary[StringName, AudioStreamWAV], laco: AudioStreamWAV) -> void:
	WorkerThreadPool.wait_for_task_completion(tarefa) # já acabou: isto só a tira da lista
	tarefa = -1
	sons = prontos
	musica.stream = laco
	musica.play()
# fim: som
