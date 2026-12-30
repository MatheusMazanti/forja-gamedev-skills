extends Node
## Autoload "Som": viola, zabumba, triângulo e pancadas calculados amostra por amostra ao abrir o jogo, em outra linha de execução. Nenhum arquivo de áudio.

const TAXA := 22050
const ESCADA: Array[int] = [62, 66, 69, 72, 74, 78, 81, 84, 86] # ré com sétima menor: cada rima seguida sobe um degrau
const ACORDES: Array[int] = [0, 0, -2, 0, 5, 0, -2, 0] # um por compasso, em semitons a partir do ré: o "sétimo abaixado" do baião

var _tocadores := {}
var _musica := AudioStreamPlayer.new()
var _tarefa := -1
var _acaso := RandomNumberGenerator.new()

func _ready() -> void:
	for grupo in ["Musica", "Efeitos"]:
		AudioServer.add_bus()
		AudioServer.set_bus_name(AudioServer.bus_count - 1, grupo)
	AudioServer.add_bus_effect(0, AudioEffectHardLimiter.new())
	_musica.bus = &"Musica"
	add_child(_musica)
	_tarefa = WorkerThreadPool.add_task(_compor)

func _exit_tree() -> void:
	if _tarefa >= 0:
		WorkerThreadPool.wait_for_task_completion(_tarefa)

func volume(grupo: StringName, de_0_a_100: float) -> void:
	AudioServer.set_bus_volume_linear(AudioServer.get_bus_index(grupo), pow(de_0_a_100 / 100.0, 2.0) * (0.45 if grupo == &"Musica" else 1.0))

func toca(nome: String, nivel := 0) -> void:
	var t: AudioStreamPlayer = _tocadores.get(nome + str(nivel), _tocadores.get(nome))
	if t: # nos primeiros instantes o som ainda está sendo calculado
		t.pitch_scale = 1.0 if nome == "viola" else randf_range(0.94, 1.06)
		t.play()

func viola(rimas_seguidas: int) -> void:
	toca("viola", mini(rimas_seguidas, ESCADA.size() - 1))

func calar() -> void:
	for t: AudioStreamPlayer in [_musica] + _tocadores.values():
		t.stop()

func andamento(vezes: float) -> void:
	_musica.pitch_scale = vezes

# ---- síntese ----

func _compor() -> void:
	_acaso.seed = 7 # o mesmo som toda vez que o jogo abre
	var efeitos := {
		"golpe0": _somar([[_ruido(0.12, 2600, 300), 0.8, 0.0], [_tom(0.14, 170, 70), 1.0, 0.0]]),
		"golpe1": _somar([[_ruido(0.2, 3200, 220), 0.9, 0.0], [_tom(0.24, 150, 48), 1.2, 0.0]]),
		"golpe2": _somar([[_ruido(0.05, 8000, 3000), 0.6, 0.0], [_ruido(0.5, 2600, 120), 1.0, 0.0], [_tom(0.5, 120, 34), 1.4, 0.0]]),
		"aparou": _somar([[_tom(0.09, 520, 380), 0.8, 0.0], [_ruido(0.05, 3000, 900), 0.5, 0.0]]),
		"defesa": _somar([[_tom(0.1, 300, 360), 0.9, 0.0], [_tom(0.14, 450, 470), 0.6, 0.06]]),
		"cura": _somar([[_corda(74, 0.5), 0.7, 0.0], [_corda(78, 0.5), 0.7, 0.08], [_corda(81, 0.6), 0.7, 0.16]]),
		"folego": _somar([[_ruido(0.3, 400, 3200), 0.7, 0.0], [_corda(81, 0.5), 0.7, 0.12]]),
		"marca": _somar([[_corda(80, 0.6), 0.8, 0.0], [_corda(86, 0.6), 0.6, 0.05]]),
		"medo": _somar([[_tom(0.4, 330, 150), 0.7, 0.0], [_tom(0.4, 349, 158), 0.6, 0.0]]),
		"forca": _somar([[_tom(0.3, 90, 180), 1.0, 0.0], [_ruido(0.3, 500, 1800), 0.5, 0.0]]),
		"no": _somar([[_ruido(0.12, 1800, 700), 0.8, 0.0], [_ruido(0.12, 1500, 500), 0.8, 0.13]]),
		"nao": _somar([[_tom(0.09, 150, 140), 1.0, 0.0], [_tom(0.12, 120, 105), 1.0, 0.11]]),
		"ronco": _somar([[_tom(0.35, 95, 62), 1.0, 0.0], [_ruido(0.35, 700, 180), 0.8, 0.0]]),
		"papel": _ruido(0.09, 6500, 2500),
		"vira": _somar([[_ruido(0.08, 5500, 2500), 0.7, 0.0], [_ruido(0.08, 6000, 2500), 0.7, 0.07], [_ruido(0.08, 6500, 2500), 0.7, 0.14]]),
		"vitoria": _somar(range(6).map(func(k): return [_corda(ESCADA[k + 1], 1.2), 0.7, k * 0.11])),
		"derrota": _somar([[_corda(69, 1.0), 0.8, 0.0], [_corda(66, 1.0), 0.8, 0.22], [_corda(62, 1.6), 0.9, 0.44]]),
	}
	for k in ESCADA.size(): # viola tem cordas em par: a segunda sai um fio desafinada e uma oitava acima
		efeitos["viola%d" % k] = _somar([[_corda(ESCADA[k], 0.8), 0.8, 0.0], [_corda(ESCADA[k] + 12.06, 0.6), 0.45, 0.012]])
	for nome: String in efeitos:
		_ligar.call_deferred(nome, _onda(efeitos[nome]))
	_por_musica.call_deferred(_onda(_baiao(), true))

func _ligar(nome: String, som: AudioStreamWAV) -> void:
	var t := AudioStreamPlayer.new()
	t.stream = som
	t.bus = &"Efeitos"
	t.volume_db = -5.0 if nome in ["papel", "vira"] else 0.0 # com o mesmo volume médio, o chiado agudo soa 4 dB mais alto que o golpe
	t.max_polyphony = 3 # dez iguais no mesmo quadro somariam 20 dB
	add_child(t)
	_tocadores[nome] = t

func _por_musica(som: AudioStreamWAV) -> void:
	_musica.stream = som
	_musica.play()

## Karplus-Strong: um sopro de ruído dando voltas em uma fila que amacia a cada volta. É a corda dedilhada.
func _corda(midi: float, dura: float) -> PackedFloat32Array:
	var volta := TAXA / (440.0 * pow(2.0, (midi - 69.0) / 12.0)) - 0.5
	var n := int(volta)
	var quebra := volta - n
	var s := PackedFloat32Array()
	s.resize(int(dura * TAXA))
	var media := 0.0
	for i in n + 1:
		s[i] = _acaso.randf_range(-1, 1)
		media += s[i] / (n + 1)
	for i in n + 1: # a média do sorteio nunca sai da fila: vira um degrau surdo, que come o volume da nota
		s[i] -= media
	for i in range(n + 1, s.size()):
		var a := s[i - n]
		var b := s[i - n - 1]
		s[i] = 0.996 * 0.5 * (lerpf(a, b, quebra) + lerpf(b, s[maxi(i - n - 2, 0)], quebra))
	return _pontas(s, 0.0)

func _tom(dura: float, de: float, ate: float) -> PackedFloat32Array:
	var s := PackedFloat32Array()
	s.resize(int(dura * TAXA))
	var fase := 0.0
	for i in s.size():
		fase += de * pow(ate / de, float(i) / s.size()) / TAXA # a fase soma: calcular sin(2πft) direto desafina
		s[i] = sin(TAU * fase) + 0.25 * sin(TAU * fase * 2.0)
	return _pontas(s, 4.0)

func _ruido(dura: float, de: float, ate: float) -> PackedFloat32Array:
	var s := PackedFloat32Array()
	s.resize(int(dura * TAXA))
	var y := 0.0
	for i in s.size():
		y += (1.0 - exp(-TAU * de * pow(ate / de, float(i) / s.size()) / TAXA)) * (_acaso.randf_range(-1, 1) - y)
		s[i] = y
	return _pontas(s, 4.5)

func _pontas(s: PackedFloat32Array, queda: float) -> PackedFloat32Array: # começa e termina em zero, para não estalar
	for i in s.size():
		s[i] *= minf(1.0, i / 60.0) * minf(1.0, (s.size() - 1 - i) / 400.0) * exp(-queda * i / s.size())
	return s

func _somar(camadas: Array) -> PackedFloat32Array: # [sinal, volume, atraso em segundos]
	var total := 0
	for c: Array in camadas:
		total = maxi(total, c[0].size() + int(c[2] * TAXA))
	var saida := PackedFloat32Array()
	saida.resize(total)
	for c: Array in camadas:
		_por(saida, c[0], c[1], int(c[2] * TAXA))
	return saida

func _por(mix: PackedFloat32Array, s: PackedFloat32Array, volume_da_camada: float, inicio: int) -> void: # o que passa do fim dá a volta: o loop fecha sem emenda
	var n := mix.size()
	for i in s.size():
		mix[(inicio + i) % n] += s[i] * volume_da_camada

## Dezesseis compassos de baião: zabumba no 1 e no "e a", triângulo por cima e a viola em arpejo.
func _baiao() -> PackedFloat32Array:
	var passo := 60.0 / 104.0 / 4.0
	var mix := PackedFloat32Array()
	mix.resize(int(16 * 8 * passo * TAXA))
	var zabumba := _tom(0.3, 105, 46)
	var bacalhau := _ruido(0.05, 3000, 1500)
	var fechado := _ruido(0.03, 11000, 9000)
	var aberto := _somar([[_tom(0.22, 5300, 5290), 0.5, 0.0], [_tom(0.22, 7900, 7880), 0.35, 0.0]])
	var cordas := {}
	for c in 16:
		for p in 8:
			var onde := int((c * 8 + p) * passo * TAXA)
			if p in [0, 3]:
				_por(mix, zabumba, 0.9 if p == 0 else 0.7, onde)
			if p in [4, 6] or (c % 4 == 3 and p == 7):
				_por(mix, bacalhau, 0.35, onde)
			_por(mix, aberto if p % 4 == 2 else fechado, 0.10 if p % 4 == 2 else 0.12, onde)
			if p in [0, 2, 3, 5, 6]:
				var nota: int = 50 + ACORDES[c % 8] + [0, 7, 12, 16, 12, 10, 16, 19][(p * 3 + (2 if c >= 8 else 0)) % 8]
				if not cordas.has(nota):
					cordas[nota] = _corda(nota + 12, 0.7)
				_por(mix, cordas[nota], 0.42 if p == 0 else 0.3, onde)
	return mix

func _onda(s: PackedFloat32Array, laco := false) -> AudioStreamWAV:
	var soma := 0.0
	var pico := 0.001
	for x in s:
		soma += x * x
		pico = maxf(pico, absf(x))
	var ganho := minf(0.126 / sqrt(soma / s.size() + 1e-9), 0.8 / pico) # todos em -18 dB de volume médio; o pico é só o teto
	var n := s.size() + int(laco)  # o laço leva uma amostra a mais, igual à primeira: loop_end no fim dos dados faz tic a cada volta
	var bytes := PackedByteArray()
	bytes.resize(n * 2)
	for i in n:
		bytes.encode_s16(i * 2, int(s[i % s.size()] * ganho * 32767))
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = TAXA
	w.data = bytes
	if laco:
		w.loop_mode = AudioStreamWAV.LOOP_FORWARD
		w.loop_end = s.size()
	return w
