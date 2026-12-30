# Som por código no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: mede a afinação da corda, o volume dos efeitos, a emenda da música, o tempo da conta e o que sai do Master. A parte de exportação web foi lida na fonte, e não rodou aqui.

## Calcular tudo ao abrir o jogo

Em GDScript, cada segundo de som custa uns 25 ms por camada, e mais 20 ms para virar WAV. É caro para gerar som ao vivo, no meio do quadro, e barato para preparar os sons do jogo inteiro enquanto o menu aparece. No teste, 10,6 s de som (três efeitos e quatro compassos de música) ficam prontos em 0,4 a 0,9 s, com a máquina ocupada, e o jogo segue desenhando.

São dois arquivos. O primeiro só faz conta:

```gdscript demo/sintese.gd#sintese
extends RefCounted
## Som calculado amostra por amostra, para rodar ao abrir o jogo. Cada função devolve um PackedFloat32Array, e onda() faz dele um AudioStreamWAV.

const TAXA := 22050 # metade da do CD: metade da conta, e só some o que passa de 11 kHz

## Tom que desliza, em hertz. A fase soma: calcular sin(TAU * f * t) direto desafina.
static func tom(dura: float, de: float, ate: float, queda := 4.0) -> PackedFloat32Array:
	var s := PackedFloat32Array()
	s.resize(int(dura * TAXA))
	var fase := 0.0
	for i in s.size():
		fase += de * pow(ate / de, float(i) / s.size()) / TAXA
		s[i] = sin(TAU * fase)
	return _envelope(s, queda)

## Chiado com o agudo cortado em `de` hertz, deslizando até `ate`: batida, sopro, papel, chimbal.
static func ruido(dura: float, de: float, ate: float, acaso: RandomNumberGenerator, queda := 4.5) -> PackedFloat32Array:
	var s := PackedFloat32Array()
	s.resize(int(dura * TAXA))
	var y := 0.0
	for i in s.size():
		y += (1.0 - exp(-TAU * de * pow(ate / de, float(i) / s.size()) / TAXA)) * (acaso.randf_range(-1.0, 1.0) - y)
		s[i] = y
	return _envelope(s, queda)

## Corda dedilhada (Karplus-Strong), para viola, harpa e baixo: um estalo de ruído dá voltas em uma fila, e cada volta sai mais macia.
## Some em `dura` segundos; a nota aguda some antes, como na viola.
static func corda(hz: float, dura: float, acaso: RandomNumberGenerator) -> PackedFloat32Array:
	var volta := TAXA / hz - 0.5 # a média de duas amostras vizinhas atrasa meia amostra
	var n := int(volta)
	var resto := volta - n # nota aguda tem volta curta: sem a parte quebrada, ela desafina
	var perda := pow(0.001, 1.0 / (hz * dura))
	var s := PackedFloat32Array()
	s.resize(int(dura * TAXA))
	var media := 0.0
	for i in range(2, n + 2):
		s[i] = acaso.randf_range(-1.0, 1.0)
		media += s[i] / n
	for i in range(2, n + 2): # a média do sorteio não sai da fila: vira um degrau que ninguém ouve, e come o volume da nota
		s[i] -= media
	for i in range(n + 2, s.size()):
		s[i] = perda * 0.5 * ((1.0 - resto) * s[i - n] + s[i - n - 1] + resto * s[i - n - 2])
	return _envelope(s, 0.0)

static func _envelope(s: PackedFloat32Array, queda: float) -> PackedFloat32Array: # começa e termina em zero, para não estalar
	var n := s.size()
	for i in n:
		s[i] *= minf(1.0, i / 40.0) * minf(1.0, (n - 1 - i) / 200.0) * exp(-queda * i / n)
	return s

## Junta camadas: cada uma é [sinal, volume, atraso em segundos].
static func somar(camadas: Array[Array]) -> PackedFloat32Array:
	var total := 0
	for c in camadas:
		var s: PackedFloat32Array = c[0]
		total = maxi(total, s.size() + int(float(c[2]) * TAXA))
	var saida := PackedFloat32Array()
	saida.resize(total)
	for c in camadas:
		por(saida, c[0] as PackedFloat32Array, float(c[1]), float(c[2]))
	return saida

## Soma um som por cima de outro, a partir de `quando`, em segundos. O que passa do fim volta para o começo: a música em laço emenda com a cauda.
static func por(mix: PackedFloat32Array, s: PackedFloat32Array, volume: float, quando: float) -> void:
	var inicio := int(quando * TAXA)
	for i in s.size():
		mix[(inicio + i) % mix.size()] += s[i] * volume

## Todo som sai com -18 dB de volume médio, contando só os trechos com som; o pico de -2 dB é o teto. É a conta do gerar_som.py.
static func onda(s: PackedFloat32Array, laco := false) -> AudioStreamWAV:
	var blocos := PackedFloat32Array() # a força de cada 50 ms
	var pico := 0.001
	for i in s.size():
		@warning_ignore("integer_division")
		if i % (TAXA / 20) == 0:
			blocos.append(0.0)
		blocos[-1] += s[i] * s[i] * 20.0 / TAXA
		pico = maxf(pico, absf(s[i]))
	var maior := blocos.duplicate()
	maior.sort()
	var soma := 0.0
	var contados := 0
	for b in blocos:
		if b >= maior[-1] * 0.01:
			soma += b
			contados += 1
	var ganho := minf(0.126 / sqrt(soma / contados + 1e-9), 0.8 / pico)
	var n := s.size() + int(laco) # o laço leva uma amostra a mais, igual à primeira: loop_end no fim dos dados faz tic a cada volta
	var bytes := PackedByteArray()
	bytes.resize(n * 2)
	for i in n:
		bytes.encode_s16(i * 2, int(s[i % s.size()] * ganho * 32767.0))
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = TAXA
	w.data = bytes
	if laco:
		w.loop_mode = AudioStreamWAV.LOOP_FORWARD
		w.loop_end = s.size()
	return w
```

O segundo é um autoload (*Project Settings → Globals → Autoload*, com o nome `Som`). Troque as receitas e a música pelas suas:

```gdscript demo/som.gd#som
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
			var nota: int = 57 + [0, 0, -4, -2][p >> 4] + [0, 7, 12, 7, 16][p % 5] # lá, lá, fá e sol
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
```

No jogo: `Som.toca(&"golpe", randf_range(0.95, 1.05))` e, para som com nota, `Som.toca(&"viola", pow(2.0, semitons / 12.0))`. A altura muda na hora de tocar, e um som serve uns 5 semitons para cada lado; além disso, a corda acelerada soa pequena (ponto de partida).

Regras que falham em silêncio:

- **Na tarefa, só conta.** `add_child`, `play` e qualquer nó da cena ficam para `call_deferred`, que roda na linha principal.
- **Um `RandomNumberGenerator` por tarefa,** com semente: o som sai igual em toda abertura.
- **`_exit_tree` espera a tarefa.** Sem isso, fechar o jogo no primeiro segundo destrói o nó no meio da conta. Se o nó é seu para apagar, use `queue_free()`: `free()` durante a conta é recusado com `Object is locked and can't be freed`.
- **`loop_end` precisa apontar para uma amostra que existe.** Com `loop_end` igual ao número de amostras, o Godot lê uma amostra que não é da onda (perto de zero, ou lixo da memória) e faz um tic a cada volta: em um seno de 200 Hz, a onda quebra mil vezes mais que o normal (medido). `onda()` grava uma amostra a mais, igual à primeira. O WAV importado com *Loop Mode: Forward* já sai certo, com `loop_end` no penúltimo.
- **Mono de 22.050 Hz basta** para efeito e viola. Chimbal e prato pedem 44.100: troque `TAXA`, e a conta dobra.

## Exportação web

Lido em 30/12/2026, não executado aqui:

- **Sem threads,** que é o padrão da exportação, a tarefa roda na hora, na linha principal ([worker_thread_pool.cpp do 4.8](https://github.com/godotengine/godot/blob/4.8-stable/core/object/worker_thread_pool.cpp), `_post_tasks`). O jogo congela enquanto calcula. Chame atrás de uma tela de carregar que já apareceu, ou leve os WAV prontos.
- **O modo de som padrão da web, *Sample*,** não tem efeitos de barramento nem som gerado ao vivo ([exporting_for_web.rst](https://github.com/godotengine/godot-docs/blob/master/tutorials/export/exporting_for_web.rst)). `AudioStreamGenerator` não funciona, e o limitador e o abafamento de `sound-mix` não agem. Para ter os dois, mude *Audio → General → Default Playback Type.web* para *Stream*, que atrasa mais o som.

## Sair com som tocando

`get_tree().quit()` com uma música no ar mostra `ObjectDB instances were leaked at exit`. Pare os tocadores e espere 0,2 s antes: `parar_tudo()`, em `sound-mix`, faz isso. Só `stop()`, sem a espera, continua acusando.
