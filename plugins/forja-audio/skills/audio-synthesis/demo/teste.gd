extends SceneTree
# mede: som, tempo
# Grava o que sai do barramento Master e mede a nota de cada moeda, os sons calculados ao abrir e o carro que soa sem parar.

const Moeda := preload("moeda.gd")
const Som := preload("som.gd")
const Sintese := preload("sintese.gd")
const Continuo := preload("continuo.gd")
const NOTAS := [880.0, 1046.5, 1174.66] # lá, dó e ré: três degraus da escala

var falhas := PackedStringArray()
var captura := AudioEffectCapture.new()
var som := PackedFloat32Array()

func exigir(ok: bool, caso: String, detalhe: String) -> void:
	print("%s %s (%s)" % ["ok  " if ok else "FALHOU:", caso, detalhe])
	if not ok:
		falhas.append(caso)

## Um tom curto, no lugar do WAV que gerar_som.py grava.
func _tom(hz: float, segundos: float) -> AudioStreamWAV:
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = 22050
	var b := PackedByteArray()
	b.resize(int(22050 * segundos) * 2)
	for i in b.size() / 2:
		b.encode_s16(i * 2, int(sin(TAU * hz * i / 22050.0) * 8000))
	w.data = b
	return w

func nova_moeda(dura: float) -> Moeda:
	var m := Moeda.new()
	for hz in NOTAS:
		m.degraus.append(_tom(hz, dura))
	root.add_child(m)
	return m

func ouvir(segundos: float) -> void:
	var fim := som.size() + int(segundos * AudioServer.get_mix_rate())
	while som.size() < fim:
		await process_frame
		for quadro in captura.get_buffer(captura.get_frames_available()):
			som.append(quadro.x)

func nivel(hz: float) -> float:
	var a := 0.0
	var b := 0.0
	var passo := TAU * hz / AudioServer.get_mix_rate()
	for i in som.size():
		a += som[i] * cos(passo * i)
		b += som[i] * sin(passo * i)
	return sqrt(a * a + b * b) * 2.0 / som.size()

## Quantos centésimos de semitom o som está longe de hz: a frequência mais forte, até 40 para cada lado.
func desvio(s: PackedFloat32Array, hz: float) -> float:
	var melhor := 0.0
	var forca := 0.0
	for c in range(-40, 41, 2):
		var a := 0.0
		var b := 0.0
		var w := TAU * hz * pow(2.0, c / 1200.0) / Sintese.TAXA
		for i in 6000:
			var x := s[2000 + i] * (1.0 - cos(TAU * i / 6000.0))
			a += x * cos(w * i)
			b += x * sin(w * i)
		if a * a + b * b > forca:
			forca = a * a + b * b
			melhor = c
	return melhor

## O maior degrau na inclinação da onda: um estalo aparece aqui, e o som normal dá a base.
func quebra(s: PackedFloat32Array) -> float:
	var m := 0.0
	for i in range(1, s.size() - 1):
		m = maxf(m, absf(s[i - 1] - 2.0 * s[i] + s[i + 1]))
	return m

func volume(s: PackedFloat32Array) -> float:
	var e := 0.0
	for x in s:
		e += x * x
	return linear_to_db(sqrt(e / s.size()) + 1e-6)

## Volume dos trechos com som, como em volume.py: a cauda e o silêncio não contam.
func volume_medio(w: AudioStreamWAV) -> float:
	var s := amostras(w)
	var blocos := range(0, s.size(), 1102).map(func(i: int) -> float: return db_to_linear(2.0 * volume(s.slice(i, i + 1102))))
	var altos := blocos.filter(func(e: float) -> bool: return e > blocos.max() * 0.01)
	return linear_to_db(sqrt(altos.reduce(func(a: float, b: float) -> float: return a + b) / altos.size()))

## A frequência mais forte do que foi gravado, entre `de` e `ate`. Uma amostra em cada `pula`, já na média delas.
func mais_forte(de: float, ate: float, passo: float, pula := 16) -> float:
	var n := som.size() / pula
	var x := PackedFloat32Array()
	x.resize(n)
	for i in n:
		for k in pula:
			x[i] += som[i * pula + k]
		x[i] *= 1.0 - cos(TAU * i / n)
	var melhor := 0.0
	var forca := 0.0
	var hz := de
	while hz < ate:
		var a := 0.0
		var b := 0.0
		var w := TAU * hz * pula / AudioServer.get_mix_rate()
		for i in n:
			a += x[i] * cos(w * i)
			b += x[i] * sin(w * i)
		if a * a + b * b > forca:
			forca = a * a + b * b
			melhor = hz
		hz += passo
	return melhor

## A força de 1300 a 1550 Hz, onde o pneu chia a 32 m/s, em dB; ou de outra faixa de 250 Hz.
func chiado(de := 1300.0) -> float:
	var e := 0.0
	for k in 26:
		e += pow(nivel(de + 10.0 * k), 2.0)
	return linear_to_db(sqrt(e) + 1e-9)

func amostras(w: AudioStreamWAV) -> PackedFloat32Array:
	var s := PackedFloat32Array()
	s.resize(w.data.size() / 2)
	for i in s.size():
		s[i] = w.data.decode_s16(i * 2) / 32768.0
	return s

## Chama o carro a cada quadro e guarda só o que soou neste trecho.
func dirigir(carro: Continuo, segundos: float, v: float, gas: float, derrapa := 0.0, molhado := 0.0, ligado := true) -> void:
	som.clear()
	captura.clear_buffer()
	while som.size() < segundos * AudioServer.get_mix_rate():
		await process_frame
		carro.quadro(root.get_process_delta_time(), v, gas, derrapa, molhado, ligado)
		for quadro in captura.get_buffer(captura.get_frames_available()):
			som.append(quadro.x)

func _initialize() -> void:
	captura.buffer_length = 2.0
	AudioServer.add_bus_effect(0, captura)
	await process_frame # em _initialize a árvore ainda não está ativa
	await testar_moeda()
	testar_sintese()
	await testar_som()
	await testar_carro()
	await create_timer(0.2).timeout # o servidor de áudio ainda solta o que tocava
	print("FALHOU: " + ", ".join(falhas) if falhas else "OK")
	quit(1 if falhas else 0)

func testar_sintese() -> void:
	var acaso := RandomNumberGenerator.new()
	acaso.seed = 3
	var tortos := [110.0, 440.0, 880.0].map(func(hz: float) -> float: return desvio(Sintese.corda(hz, 1.2, acaso), hz))
	exigir(tortos.all(func(c: float) -> bool: return absf(c) <= 2.0), "a corda sai afinada", "em 110, 440 e 880 Hz, erra %.0f, %.0f e %.0f centésimos de semitom" % tortos)
	var surdo := 0.0
	for vez in 8:
		var x := Sintese.corda(440.0, 1.2, acaso).slice(3000, 3000 + 1002) # 20 ondas inteiras: a média delas é o degrau
		surdo = maxf(surdo, pow(Array(x).reduce(func(a: float, b: float) -> float: return a + b) / x.size(), 2.0) / db_to_linear(2.0 * volume(x)))
	exigir(surdo < 0.01, "a corda não carrega um degrau surdo", "em oito sorteios, até %.1f%% da força não se ouve" % (100.0 * surdo))
	var tom := Sintese.tom(1.0, 200.0, 800.0, 0.0)
	var voltas := 0
	for i in tom.size() - 1:
		voltas += int(tom[i] < 0.0 and tom[i + 1] >= 0.0)
	exigir(absi(voltas - 433) <= 2, "o tom que desliza não desafina", "%d voltas em 1 s; de 200 a 800 Hz são 433, e a conta sem somar a fase daria 800" % voltas)
	var pontas := [Sintese.tom(0.2, 300, 100), Sintese.ruido(0.2, 3000, 300, acaso), Sintese.corda(300, 0.4, acaso)].all(func(s: PackedFloat32Array) -> bool: return s[0] == 0.0 and s[-1] == 0.0)
	exigir(pontas, "todo som começa e termina em zero", "tom, ruído e corda")

func testar_som() -> void:
	var jogo := Som.new()
	var inicio := Time.get_ticks_msec()
	root.add_child(jogo)
	var quadros := 0
	while jogo.sons.is_empty() and Time.get_ticks_msec() - inicio < 20000:
		await process_frame
		quadros += 1
	var ms := Time.get_ticks_msec() - inicio
	var segundos := jogo.musica.stream.get_length()
	for w: AudioStreamWAV in jogo.sons.values():
		segundos += w.get_length()
	exigir(quadros > 5, "a conta roda em outra linha, e o jogo não para", "%d quadros enquanto %.1f s de som ficavam prontos, em %d ms" % [quadros, segundos, ms])
	var niveis := jogo.sons.values().map(volume_medio)
	exigir(niveis.max() < -17.9 and niveis.min() > -21.0, "os efeitos saem no mesmo volume", "de %.1f a %.1f dB" % [niveis.min(), niveis.max()])
	var laco := amostras(jogo.musica.stream as AudioStreamWAV)
	var fim := laco.size()
	var emenda := absf(laco[fim - 2] - 2.0 * laco[fim - 1] + laco[0])
	var ataque := quebra(laco.slice(0, 60))
	exigir(laco[0] != 0.0 and emenda < ataque, "a música em laço emenda sem estalo e com a cauda", "o bumbo e a corda do primeiro tempo nascem em zero, e a volta começa em %.3f, que é a cauda; quebra de %.4f na emenda, e até %.4f logo depois, no ataque" % [laco[0], emenda, ataque])
	exigir(jogo.musica.playing, "a música começa sozinha", "")
	jogo.musica.stop()
	som.clear()
	captura.clear_buffer()
	await ouvir(0.1)
	jogo.toca(&"viola", pow(2.0, 3.0 / 12.0))
	som.clear()
	await ouvir(0.4)
	var ouvida := mais_forte(300.0, 700.0, 1.0, 8)
	exigir(absf(ouvida - 523.25) < 3.0, "toca() sai na altura pedida", "lá, três semitons acima: %.0f Hz" % ouvida)
	jogo.free()
	jogo = Som.new()
	root.add_child(jogo)
	inicio = Time.get_ticks_msec()
	root.remove_child(jogo) # é o que acontece ao fechar o jogo
	ms = Time.get_ticks_msec() - inicio
	exigir(ms > 15, "sair no meio da conta espera a tarefa acabar", "%d ms" % ms)
	jogo.free()
	jogo = Som.new()
	root.add_child(jogo)
	jogo.queue_free()
	for i in 3:
		await process_frame
	exigir(not is_instance_valid(jogo), "queue_free no meio da conta apaga o nó, sem erro", "")

func testar_carro() -> void:
	var inicio := Time.get_ticks_msec()
	var carro := Continuo.new()
	root.add_child(carro)
	print("     cinco laços de 2 s prontos em %d ms" % (Time.get_ticks_msec() - inicio))
	som.clear()
	captura.clear_buffer()
	await ouvir(0.1)
	exigir(volume(som) < -60.0, "antes do primeiro quadro(), o carro está calado", "%.0f dB" % volume(som))
	await dirigir(carro, 0.5, 13.8, 1.0)
	await dirigir(carro, 0.3, 13.8, 1.0)
	var antes := mais_forte(60.0, 250.0, 0.5)
	await dirigir(carro, 0.5, 14.4, 1.0)
	await dirigir(carro, 0.3, 14.4, 1.0)
	var depois := mais_forte(60.0, 250.0, 0.5)
	exigir(absf(antes - 203.7) < 2.0, "a altura do motor é o número de explosões por segundo", "a 13,8 m/s em primeira, 6111 giros: %.1f Hz, e a conta dá 203,7" % antes)
	exigir(absf(depois - 119.0) < 2.0, "ao trocar de marcha, o som cai", "a 14,4 m/s, já em segunda: %.1f Hz, e a conta dá 119,0" % depois)
	var trocas := 0
	var marcha := carro.cambio.marcha
	for q in 300: # 5 s com a velocidade tremendo 3% em volta da troca
		carro.cambio.quadro(14.0 * (1.0 + 0.03 * sin(q * 0.4)), 1.0, 1.0 / 60.0)
		trocas += int(carro.cambio.marcha != marcha)
		marcha = carro.cambio.marcha
	exigir(trocas <= 1, "na velocidade da troca, a marcha não fica indo e voltando", "%d trocas em 5 s" % trocas)
	for q in 60:
		carro.cambio.quadro(5.0, 0.0, 1.0 / 60.0)
	exigir(carro.cambio.marcha == 0, "ao frear, as marchas descem", "a 5 m/s, marcha %d" % (carro.cambio.marcha + 1))
	await dirigir(carro, 0.6, 32.0, 1.0)
	carro.solto.play() # do começo do laço: a emenda cai 1,09 s depois, e nunca nos 0,2 s que servem de base
	carro.cheio.play()
	await dirigir(carro, 0.1, 32.0, 1.0)
	await dirigir(carro, 1.3, 32.0, 1.0) # passa pela emenda dos dois laços do motor
	var forte := volume(som)
	var base := quebra(som.slice(0, 8820))
	exigir(quebra(som) < base * 1.5, "o laço do motor emenda sem estalo", "maior quebra da onda em 1,3 s: %.2f vezes a dos primeiros 0,2 s" % (quebra(som) / base))
	var pior := 0.0
	for i in 5:
		await dirigir(carro, 0.1, 32.0, float(i % 2))
		pior = maxf(pior, quebra(som))
	exigir(pior < base * 1.5, "o gás batendo não estala", "%.2f vezes a quebra do motor em gás cheio" % (pior / base))
	await dirigir(carro, 0.4, 32.0, 0.0)
	await dirigir(carro, 0.3, 32.0, 0.0)
	var fraco := volume(som)
	var seco := chiado()
	exigir(forte - fraco > 5.0 and forte - fraco < 9.0, "o motor sobe de volume com o gás", "%.1f dB" % (forte - fraco))
	await dirigir(carro, 0.3, -32.0, 0.0, 1.0) # rodou, e anda de costas
	await dirigir(carro, 0.3, -32.0, 0.0, 1.0)
	exigir(volume(som) - fraco > 2.0 and chiado() - seco > 10.0, "o pneu chia quando derrapa", "%+.1f dB no total, e %+.1f dB de 1300 a 1550 Hz" % [volume(som) - fraco, chiado() - seco])
	await dirigir(carro, 0.4, 32.0, 0.0, 0.0, 1.0)
	await dirigir(carro, 0.3, 32.0, 0.0, 0.0, 1.0)
	var molhada := chiado(5000.0)
	await dirigir(carro, 0.4, 32.0, 0.0)
	await dirigir(carro, 0.3, 32.0, 0.0)
	exigir(molhada - chiado(5000.0) > 10.0, "a água só soa no molhado", "%+.1f dB de 5000 a 5250 Hz" % (molhada - chiado(5000.0)))
	AudioServer.add_bus(1)
	AudioServer.set_bus_name(1, &"Efeitos")
	AudioServer.set_bus_mute(1, true)
	await dirigir(carro, 0.4, 32.0, 1.0)
	await dirigir(carro, 0.1, 32.0, 1.0)
	exigir(volume(som) < -60.0, "o carro sai pelo grupo de efeitos", "com o grupo mudo, %.0f dB" % volume(som))
	AudioServer.remove_bus(1)
	carro.solto.stop()
	carro.cheio.stop() # só com o motor calado dá para medir o vento
	var ventos := []
	for v: float in [10.0, 58.0]:
		await dirigir(carro, 0.4, v, 0.0)
		await dirigir(carro, 0.3, v, 0.0)
		ventos.append(volume(som))
	exigir(ventos[1] > -40.0 and ventos[1] - ventos[0] > 24.0, "o vento cresce com o quadrado da velocidade", "%.0f dB a 10 m/s e %.0f dB a 58; a conta dá 31 a mais" % ventos)
	carro.solto.play()
	carro.cheio.play()
	await dirigir(carro, 0.4, 32.0, 0.0)
	paused = true # o menu de pausa, sem ninguém chamar quadro()
	captura.clear_buffer()
	await ouvir(0.3)
	som.clear()
	await ouvir(0.1)
	exigir(volume(som) < -60.0, "a pausa do jogo cala o carro sozinha", "%.0f dB" % volume(som))
	paused = false
	await dirigir(carro, 0.4, 32.0, 0.0, 0.0, 0.0, false)
	await dirigir(carro, 0.1, 32.0, 0.0, 0.0, 0.0, false)
	exigir(volume(som) < -60.0, "desligado, o carro cala", "%.0f dB" % volume(som))
	carro.free()

func testar_moeda() -> void:
	var moeda := nova_moeda(0.2)
	var ouvidas := []
	for agora in [0.0, 0.5, 1.0, 1.5, 3.0]: # três degraus, um a mais que a escada, e uma depois da pausa
		moeda.tocar(agora)
		som.clear()
		captura.clear_buffer()
		await ouvir(0.35) # a moeda dura 0,2 s: a seguinte começa no silêncio
		var forca := NOTAS.map(nivel)
		ouvidas.append(forca.find(forca.max()) if forca.max() > 0.01 else -1)
	exigir(ouvidas.slice(0, 3) == [0, 1, 2], "moedas seguidas sobem a escala", "degraus ouvidos: %s" % [ouvidas])
	exigir(ouvidas[3] == 2, "no fim da escada, a moeda fica no último degrau", "degrau %d" % ouvidas[3])
	exigir(ouvidas[4] == 0, "depois da pausa, a escada recomeça", "degrau %d" % ouvidas[4])

	moeda.free()
	moeda = nova_moeda(2.0) # a segunda começa bem antes de a primeira acabar, mesmo em máquina lenta
	moeda.tocar(0.0)
	await ouvir(0.05)
	moeda.tocar(0.05)
	som.clear()
	captura.clear_buffer()
	await ouvir(0.1)
	exigir(nivel(NOTAS[0]) > 0.03 and nivel(NOTAS[1]) > 0.03, "uma moeda não corta a anterior", "as duas soam juntas, em %.2f e %.2f" % [nivel(NOTAS[0]), nivel(NOTAS[1])])
	moeda.free()
	await create_timer(0.1).timeout
