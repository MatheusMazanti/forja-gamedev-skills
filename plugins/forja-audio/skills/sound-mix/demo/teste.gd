extends SceneTree
# mede: som, tempo
# Grava o que sai do Master e mede o volume de cada grupo pela frequência do tom que ele toca.

const Mixagem := preload("mixagem.gd")
const Gravador := preload("gravador.gd")
const PEDIDO := { &"Voz": 0.0, &"Efeitos": -6.0, &"Interface": -9.0, &"Musica": -14.0, &"Ambiente": -18.0 }

var falhas := PackedStringArray()
var captura := AudioEffectCapture.new()
var som := PackedFloat32Array()
var taxa := 0.0

func exigir(ok: bool, caso: String, detalhe: String) -> void:
	print("%s %s (%s)" % ["ok  " if ok else "FALHOU:", caso, detalhe])
	if not ok:
		falhas.append(caso)

static func tom(hz: float, segundos: float, laco := false, amplitude := 3000.0) -> AudioStreamWAV:
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = 44100
	var n := int(44100 * segundos)
	var b := PackedByteArray()
	b.resize((n + 1) * 2) # uma amostra a mais: com loop_end no fim dos dados, o Godot faz tic a cada volta
	for i in n + 1:
		b.encode_s16(i * 2, int(sin(TAU * hz * i / 44100.0) * amplitude))
	w.data = b
	if laco:
		w.loop_mode = AudioStreamWAV.LOOP_FORWARD
		w.loop_end = n
	return w

## Grava exatamente este tempo: com a sobra de um quadro lento, nivel() mediria outro instante do som.
func gravar(segundos: float) -> void:
	captura.clear_buffer()
	som.clear()
	var fim := int(segundos * taxa)
	while som.size() < fim:
		await process_frame
		for quadro in captura.get_buffer(mini(captura.get_frames_available(), fim - som.size())):
			som.append(quadro.x)

## Volume de uma frequência, em dB, nos últimos 50 ms gravados.
func nivel(hz: float) -> float:
	var a := 0.0
	var b := 0.0
	var n := int(taxa * 0.05)
	for i in n:
		var x := som[som.size() - n + i]
		a += x * cos(TAU * hz * i / taxa)
		b += x * sin(TAU * hz * i / taxa)
	return linear_to_db(maxf(sqrt(a * a + b * b) * 2.0 / n, 1e-6))

## O ganho do jogo inteiro entra antes do limitador. O pico sai do medidor do Master, que vem depois do volume dele.
func testar_volume_do_jogo(mix: Mixagem) -> void:
	var t := AudioStreamPlayer.new()
	t.stream = tom(400, 1.0, true)
	t.bus = &"Voz"
	root.add_child(t)
	t.play()
	await gravar(0.2)
	var antes := nivel(400)
	mix.volume_do_jogo(8.0)
	await gravar(0.2)
	exigir(absf(nivel(400) - antes - 8.0) < 0.3, "volume_do_jogo sobe o jogo inteiro", "pedidos 8 dB, e saiu %+.1f dB" % (nivel(400) - antes))
	t.stream = tom(400, 1.0, true, 26000.0) # -2 dB: com mais 8, passaria do máximo
	t.play()
	await gravar(0.3)
	var antes_dele := AudioServer.get_bus_peak_volume_left_db(0, 0)
	mix.volume_do_jogo(0.0)
	AudioServer.set_bus_volume_db(0, 8.0)
	await gravar(0.3)
	var depois_dele := AudioServer.get_bus_peak_volume_left_db(0, 0)
	AudioServer.set_bus_volume_db(0, 0.0)
	exigir(antes_dele <= 0.0 and depois_dele > 3.0, "o ganho do jogo não distorce, e o volume do Master distorce", "pico de %+.1f dB com volume_do_jogo(8), e de %+.1f dB com o Master em +8" % [antes_dele, depois_dele])
	t.free()
	await gravar(0.2)

func testar_gravador() -> void:
	var gravador := Gravador.new()
	root.add_child(gravador)
	var t := AudioStreamPlayer.new()
	t.stream = tom(400, 1.0, true)
	root.add_child(t)
	t.play()
	var tecla := InputEventKey.new()
	tecla.keycode = KEY_F9
	for i in 2: # começa e termina
		tecla.pressed = true
		root.push_input(tecla)
		tecla = tecla.duplicate()
		tecla.pressed = false
		root.push_input(tecla)
		if i == 0:
			await gravar(0.5)
	t.free()
	var wav := AudioStreamWAV.load_from_file(Gravador.ARQUIVO)
	var pico := 0
	for i in range(0, wav.data.size() if wav else 0, 2):
		pico = maxi(pico, absi(wav.data.decode_s16(i)))
	exigir(pico > 2900 and pico < 3100 and wav.get_length() > 0.3, "a tecla F9 grava o que sai do Master", "%.1f s, com pico de %d; o tom tem 3000" % [wav.get_length() if wav else 0.0, pico])
	gravador.free()

## Fecha um jogo com música tocando, em outro processo, com e sem parar o som antes. O aviso depende de onde a linha do áudio está: sair.gd escolhe o pior momento, e cada jeito roda seis vezes.
func testar_saida() -> void:
	const VEZES := 6
	var saidas := []
	saidas.resize(2 * VEZES)
	var fechar := func(i: int) -> void:
		var linhas := []
		OS.execute(OS.get_executable_path(), ["--headless", "--path", ProjectSettings.globalize_path("res://"), "--script", "res://demo/sair.gd", "--", "seco" if i < VEZES else "parar"], linhas, true)
		saidas[i] = linhas[0]
	WorkerThreadPool.wait_for_group_task_completion(WorkerThreadPool.add_group_task(fechar, saidas.size(), 4))
	var avisou := func(s: String) -> bool: return "leaked at exit" in s
	var avisos := [saidas.slice(0, VEZES).filter(avisou).size(), saidas.slice(VEZES).filter(avisou).size()]
	exigir(avisos[0] > 0 and avisos[1] == 0, "parar_tudo antes de sair não deixa vazamento", "em 6 vezes, avisou sem parar: %d; parando antes: %d" % avisos)

func _initialize() -> void:
	captura.buffer_length = 2.0
	taxa = AudioServer.get_mix_rate()
	await process_frame # em _initialize a árvore ainda não está ativa
	var mix := Mixagem.new()
	root.add_child(mix)
	AudioServer.add_bus_effect(0, captura) # depois do limitador: é o que o jogador ouve
	var original := linear_to_db(3000.0 / 32768.0)

	var medidos := {}
	for grupo in PEDIDO:
		var t := AudioStreamPlayer.new()
		t.stream = tom(400, 1.0, true)
		t.bus = grupo
		root.add_child(t)
		t.play()
		await gravar(0.15)
		medidos[grupo] = snappedf(nivel(400) - original, 0.1)
		t.free()
		await gravar(0.1)
	var certo := medidos.keys().all(func(g): return absf(medidos[g] - PEDIDO[g]) < 0.5)
	exigir(certo, "cada grupo sai no volume dele", str(medidos))

	var musica := AudioStreamPlayer.new()
	musica.stream = tom(200, 1.0, true)
	musica.bus = &"Musica"
	root.add_child(musica)
	musica.play()
	await gravar(0.2)
	var antes := nivel(200)
	mix.falar(tom(1000, 0.6))
	await gravar(0.4)
	var durante := nivel(200)
	await gravar(1.0)
	var depois := nivel(200)
	exigir(absf(durante - antes + 8.0) < 0.5, "a voz abaixa a música em 8 dB", "%.1f dB" % (durante - antes))
	exigir(absf(depois - antes) < 0.5, "a música volta quando a voz acaba", "%.1f dB" % (depois - antes))
	mix.falar(tom(1000, 0.3))
	await gravar(0.45)
	mix.falar(tom(1000, 0.8)) # a música ainda está voltando da fala anterior
	await gravar(0.7)
	exigir(absf(nivel(200) - antes + 8.0) < 0.5, "uma fala logo depois da outra mantém a música baixa", "%.1f dB no fim da segunda" % (nivel(200) - antes))
	await gravar(0.8)
	mix.volume_do_jogador(&"Musica", 0.5)
	await gravar(0.2)
	exigir(absf(nivel(200) - antes + 6.0) < 0.5, "o volume do jogador vale para o grupo", "metade do controle: %.1f dB" % (nivel(200) - antes))

	mix.volume_do_jogador(&"Voz", 0.5)
	mix.falar(tom(1000, 0.4))
	await gravar(0.3)
	exigir(absf(nivel(1000) - original + 6.0) < 0.5, "a fala sai pelo grupo Voz", "com o controle da voz na metade: %.1f dB" % (nivel(1000) - original))
	mix.volume_do_jogador(&"Voz", 1.0)
	await gravar(0.8)

	# A fase recarrega no meio de uma fala, e o nó nasce de novo.
	antes = nivel(200)
	var barramentos := [AudioServer.bus_count, AudioServer.get_bus_effect_count(0)]
	mix.falar(tom(1000, 5.0))
	await gravar(0.3)
	mix.free()
	mix = Mixagem.new()
	root.add_child(mix)
	await gravar(0.3)
	var agora := [AudioServer.bus_count, AudioServer.get_bus_effect_count(0)]
	exigir(agora == barramentos, "criar o nó de novo não duplica os grupos", "barramentos e efeitos do Master: %s e %s" % [barramentos, agora])
	exigir(absf(nivel(200) - antes) < 0.5, "a fala cortada pela troca de cena não deixa a música baixa", "%.1f dB" % (nivel(200) - antes))
	mix.falar(tom(1000, 0.6))
	await gravar(0.4)
	exigir(absf(nivel(200) - antes + 8.0) < 0.5, "a voz abaixa a música em 8 dB também no nó novo", "%.1f dB" % (nivel(200) - antes))
	await gravar(0.3)
	musica.free()

	var moeda := tom(600, 0.5)
	mix.efeito(moeda)
	await gravar(0.15)
	var uma := nivel(600)
	exigir(absf(uma - original + 6.0) < 0.5, "o efeito sai pelo grupo Efeitos", "%.1f dB" % (uma - original))
	await gravar(0.5)
	for i in 10:
		mix.efeito(moeda)
	await gravar(0.15)
	exigir(absf(nivel(600) - uma - linear_to_db(3)) < 0.5, "dez disparos tocam só três cópias", "+%.1f dB; dez cópias dariam +20" % (nivel(600) - uma))

	await gravar(0.6)
	var em_partes := tom(600, 0.2) # 0,2 s em 600 Hz e depois 800 Hz: dá para ouvir a idade de cada cópia
	em_partes.data += tom(800, 0.6).data
	for i in 3:
		mix.efeito(em_partes)
	await gravar(0.3)
	mix.efeito(em_partes)
	await gravar(0.12)
	var idades := [nivel(600) - uma, nivel(800) - uma]
	exigir(absf(idades[0]) < 0.5 and absf(idades[1] - linear_to_db(2)) < 0.5, "o disparo novo entra no lugar da cópia mais antiga", "uma cópia nova, %+.1f dB, e duas antigas, %+.1f dB" % idades)

	await gravar(0.8)
	em_partes = tom(600, 0.4)
	em_partes.data += tom(800, 0.8).data
	mix.efeito(em_partes)
	await gravar(0.5) # esta já passou para 800 Hz
	mix.efeito(em_partes)
	mix.efeito(em_partes)
	await gravar(0.03)
	mix.efeito(em_partes)
	await gravar(0.1)
	exigir(nivel(800) - uma < -20.0 and nivel(600) - uma > -3.0, "das três cópias, sai a que começou primeiro", "ela, %+.1f dB; as mais novas, %+.1f dB" % [nivel(800) - uma, nivel(600) - uma])

	await gravar(0.6)
	var gravacoes: Array[AudioStream] = [tom(600, 0.5), tom(600, 0.5), tom(600, 0.5), tom(600, 0.5)]
	var sorteio := AudioStreamRandomizer.new()
	for gravacao in gravacoes:
		sorteio.add_stream(-1, gravacao)
	for i in 10:
		mix.efeito(sorteio)
	await gravar(0.15)
	exigir(absf(nivel(600) - uma - linear_to_db(3)) < 0.5, "quatro gravações da mesma moeda dividem o limite", "+%.1f dB; um limite por arquivo daria +20" % (nivel(600) - uma))

	for i in 3:
		var alto := AudioStreamPlayer.new()
		alto.stream = tom(300, 0.4, false, 30000.0)
		alto.bus = &"Voz"
		root.add_child(alto)
		alto.play()
	await gravar(0.3)
	var pico := 0.0
	for x in som:
		pico = maxf(pico, absf(x))
	exigir(pico > 0.5 and pico <= 1.0, "o limitador segura a saída em 0 dB", "pico de %.2f; a soma passa de 2,7" % pico)
	await gravar(0.2)

	await testar_volume_do_jogo(mix)
	await testar_gravador()
	testar_saida()

	# O Compressor em sidechain. Se isto mudar em outra versão, o texto da skill muda junto.
	var compressor := AudioEffectCompressor.new()
	compressor.sidechain = &"Voz"
	compressor.threshold = -15.0
	compressor.ratio = 4.0
	AudioServer.add_bus_effect(AudioServer.get_bus_index(&"Musica"), compressor)
	musica = AudioStreamPlayer.new()
	musica.stream = tom(200, 1.0, true)
	musica.bus = &"Musica"
	root.add_child(musica)
	musica.play()
	await gravar(0.3)
	antes = nivel(200)
	var voz := AudioStreamPlayer.new()
	voz.stream = tom(1000, 1.0, true, 32767.0 * db_to_linear(-10.0))
	voz.bus = &"Voz"
	root.add_child(voz)
	voz.play()
	await gravar(0.4)
	var queda := antes - nivel(200)
	exigir(absf(queda - 7.8) < 0.5, "o Compressor em sidechain reduz o dobro da conta", "a música caiu %.1f dB; a conta daria (15 - 10) x (1 - 1/4) = 3,75" % queda)
	voz.free()
	musica.free()

	mix.free()
	await create_timer(0.1).timeout # o servidor de áudio ainda solta o que tocava
	print("FALHOU: " + ", ".join(falhas) if falhas else "OK")
	quit(1 if falhas else 0)
