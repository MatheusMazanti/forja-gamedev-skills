# trecho: sintese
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
# fim: sintese
