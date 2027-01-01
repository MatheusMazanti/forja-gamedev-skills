extends SceneTree
# mede: som, tempo, arquivo
# Grava o que sai do barramento Master e mede em que instante cada trecho é ouvido.
# Os OGG são tons de 2 s: base 220 Hz, perigo 330 Hz, combate 660 Hz. A 240 BPM em 4/4, um compasso dura 1 s.

const Trilha := preload("trilha.gd")
const PASSO := 0.01 # resolução da medida, em segundos

## Anota os avisos que a trilha dá no console.
class Avisos extends Logger:
	var textos := PackedStringArray()
	func _log_error(_funcao: String, _arquivo: String, _linha: int, codigo: String, _motivo: String, _editor: bool, _tipo: int, _pilha: Array[ScriptBacktrace]) -> void:
		textos.append(codigo)

var falhas := PackedStringArray()
var captura := AudioEffectCapture.new()
var som := PackedFloat32Array()
var taxa := 0.0
var trilha: Trilha
var estado := Trilha.Trecho.EXPLORACAO
var informar := true # o jogo repete o estado em todo quadro

func exigir(ok: bool, caso: String, detalhe: String) -> void:
	print("%s %s (%s)" % ["ok  " if ok else "FALHOU:", caso, detalhe])
	if not ok:
		falhas.append(caso)

func _ogg(nome: String) -> AudioStreamOggVorbis:
	var s := AudioStreamOggVorbis.load_from_file("res://demo/%s.ogg" % nome)
	s.bpm = 240
	s.beat_count = 8
	s.bar_beats = 4
	s.loop = true
	return s

func _wav(hz: float, segundos: float, laco: bool) -> AudioStreamWAV:
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = 22050
	var n := int(22050 * segundos)
	var b := PackedByteArray()
	b.resize(n * 2)
	for i in n:
		b.encode_s16(i * 2, int(sin(TAU * hz * i / 22050.0) * 4000))
	w.data = b
	if laco:
		w.loop_mode = AudioStreamWAV.LOOP_FORWARD
		w.loop_end = n
	return w

## Joga por alguns segundos de som. O jogo informa o estado em todo quadro, como faria de verdade.
func jogar(segundos: float) -> void:
	var fim := som.size() + int(segundos * taxa)
	while som.size() < fim:
		if informar:
			trilha.ir_para(estado)
		await process_frame
		for quadro in captura.get_buffer(captura.get_frames_available()):
			if som.size() or absf(quadro.x) > 0.0005: # o relógio começa na primeira amostra com som
				som.append(quadro.x)

## Joga até o trecho virar o atual, com limite de 3 s, e mais um pouco para gravar o som dele.
func jogar_ate_virar(trecho: Trilha.Trecho) -> void:
	var limite := som.size() + int(3.0 * taxa)
	while trilha.get_stream_playback().get_current_clip_index() != trecho and som.size() < limite:
		await jogar(0.02)
	await jogar(0.3)

## Mistura um som direto, sem passar pelo barramento, e guarda em `som`.
func gravar_direto(faixa: AudioStream, segundos: float) -> void:
	var leitura := faixa.instantiate_playback()
	leitura.start()
	som.clear()
	for quadro in leitura.mix_audio(1.0, int(segundos * taxa)):
		som.append(quadro.x)

## Amplitude de uma frequência no trecho que começa em t.
func nivel(hz: float, t: float, duracao := PASSO) -> float:
	var a := 0.0
	var b := 0.0
	var n := int(taxa * duracao)
	for i in n:
		var x := som[int(t * taxa) + i]
		a += x * cos(TAU * hz * i / taxa)
		b += x * sin(TAU * hz * i / taxa)
	return sqrt(a * a + b * b) * 2.0 / n

## Amplitude de uma frequência no que acabou de ser gravado.
func agora(hz: float) -> float:
	const JANELA := 8.0 / 110.0 # um número inteiro de ondas de 220 e de 330 Hz: uma não aparece na medida da outra
	return nivel(hz, som.size() / taxa - JANELA, JANELA)

## Primeiro instante, a partir de t, em que a frequência passa a ser ouvida. -1 se nunca.
func quando(hz: float, t: float) -> float:
	while (t + PASSO) * taxa < som.size():
		if nivel(hz, t) > 0.05:
			return t
		t += PASSO
	return -1.0

func maior_silencio() -> float:
	var maior := 0
	var atual := 0
	for x in som:
		atual = atual + 1 if absf(x) < 0.001 else 0
		maior = maxi(maior, atual)
	return maior / taxa

func tocar(base: AudioStream, perigo: AudioStream, combate: AudioStream, vitoria: AudioStream) -> void:
	trilha = Trilha.new()
	root.add_child(trilha)
	captura.clear_buffer()
	som.clear()
	estado = Trilha.Trecho.EXPLORACAO
	trilha.montar(base, perigo, combate, vitoria)

## Importa o OGG pela linha de comando, com e sem as linhas de importar.ini, e devolve o que o jogo carregaria.
func importar(mudar: bool) -> AudioStreamOggVorbis:
	const AJUSTES := "res://demo/base.ogg.import"
	if mudar:
		var texto := FileAccess.get_file_as_string(AJUSTES)
		for linha in FileAccess.get_file_as_string("res://demo/importar.ini").split("\n", false):
			if not linha.begins_with(";"):
				texto = RegEx.create_from_string("(?m)^%s=.*$" % linha.get_slice("=", 0)).sub(texto, linha)
		OS.delay_msec(1100) # o Godot compara a data do arquivo em segundos: mudado no mesmo segundo, ele não importa de novo
		FileAccess.open(AJUSTES, FileAccess.WRITE).store_string(texto)
	OS.execute(OS.get_executable_path(), ["--headless", "--path", ProjectSettings.globalize_path("res://"), "--import"])
	return ResourceLoader.load("res://demo/base.ogg", "", ResourceLoader.CACHE_MODE_IGNORE) as AudioStreamOggVorbis

func _initialize() -> void:
	var avisos := Avisos.new()
	OS.add_logger(avisos)
	var cru := importar(false)
	var pronto := importar(true)
	exigir(cru.bpm == 0.0 and not cru.loop and pronto.bpm == 120.0 and pronto.beat_count == 32 and pronto.bar_beats == 4 and pronto.loop and pronto.loop_offset > 0.0,
		"as linhas do .import chegam ao arquivo que o jogo carrega", "BPM %.0f, %d batidas, compasso de %d, loop %s a partir de %.0f s; sem elas, BPM %.0f" % [pronto.bpm, pronto.beat_count, pronto.bar_beats, pronto.loop, pronto.loop_offset, cru.bpm])

	var posicoes := []
	for batidas in [0, 4]: # 4 batidas são 1 s, a metade do arquivo
		var faixa := _ogg("base")
		faixa.beat_count = batidas
		var leitura := faixa.instantiate_playback()
		leitura.start()
		leitura.mix_audio(1.0, int(1.5 * AudioServer.get_mix_rate()))
		posicoes.append(leitura.get_playback_position())
	exigir(posicoes[0] > 1.4 and absf(posicoes[1] - 0.5) < 0.05, "beat_count diz onde o loop recomeça", "depois de 1,5 s, a música está em %.2f s sem ele e em %.2f s com 4 batidas" % posicoes)

	# cauda.ogg tem duas voltas de 1 s. A última nota de cada uma (800 Hz) dura 0,7 s além do fim. O loop fecha em 2 s.
	taxa = AudioServer.get_mix_rate()
	var volta_em := pronto.loop_offset / (pronto.beat_count * 60.0 / pronto.bpm) # importar.ini manda voltar ao meio do arquivo
	var caudas := []
	for parte in [0.0, volta_em]:
		var faixa := _ogg("cauda")
		faixa.loop_offset = parte * 2.0
		gravar_direto(faixa, 2.5)
		caudas.append(nivel(800, 2.03, 0.05))
	exigir(caudas[0] < 0.005 and caudas[1] > 0.05, "a cauda da última nota atravessa a emenda", "800 Hz logo depois do loop: %.4f voltando ao começo e %.4f voltando à segunda volta" % caudas)

	var revezando := []
	for x in [0.0, 0.25, 0.5, 0.75, 1.0]:
		var par := AudioStreamSynchronized.new()
		par.stream_count = 2
		par.set_sync_stream(0, _wav(300, 1.0, true))
		par.set_sync_stream(1, _wav(500, 1.0, true))
		Trilha.revezar(par, 0, 1, x)
		gravar_direto(par, 0.5)
		revezando.append(Vector2(nivel(300, 0.2, 0.1), nivel(500, 0.2, 0.1)))
	var maior := 0.0
	for v in revezando:
		maior = maxf(maior, absf(linear_to_db(v.length() / revezando[0].length())))
	exigir(maior < 0.5 and revezando[4].x < 0.001 and revezando[0].y < 0.001, "revezar duas camadas não muda o volume geral", "varia %.1f dB; no meio, cada uma fica em %.1f dB" % [maior, linear_to_db(revezando[2].x / revezando[0].x)])
	som.clear()

	captura.buffer_length = 2.0
	AudioServer.add_bus_effect(0, captura)
	await process_frame # em _initialize a árvore ainda não está ativa

	tocar(_ogg("base"), _ogg("perigo"), _ogg("combate"), _wav(990, 0.5, false))
	trilha.calma = 0.0 # nesta parte, a volta à exploração vale na hora
	await jogar(0.12)
	var perigo := [agora(330)] # volume da camada antes de o jogo informar a tensão, e depois com 0,5, 1 e 0
	for tensao in [0.5, 1.0, 0.0]:
		trilha.ajustar_tensao(tensao)
		await jogar(0.12)
		perigo.append(agora(330))
	await jogar(1.05 - som.size() / taxa) # o compasso acabou de virar: dá tempo de o inimigo sumir e voltar antes do próximo
	var pedido := som.size() / taxa
	estado = Trilha.Trecho.COMBATE
	await jogar(0.05)
	estado = Trilha.Trecho.EXPLORACAO # o inimigo sumiu e voltou antes de o compasso virar
	await jogar(0.05)
	estado = Trilha.Trecho.COMBATE
	await jogar_ate_virar(Trilha.Trecho.COMBATE)
	trilha.ir_para(Trilha.Trecho.VITORIA)
	estado = Trilha.Trecho.EXPLORACAO
	await jogar_ate_virar(Trilha.Trecho.VITORIA)
	await jogar_ate_virar(Trilha.Trecho.EXPLORACAO)
	trilha.free()
	exigir(maior_silencio() < 0.05, "a música nunca fica muda", "maior silêncio de %.2f s" % maior_silencio())
	exigir(perigo[0] < 0.002 and perigo[2] > 0.05, "a camada de perigo entra com a tensão", "de %.4f para %.4f" % [perigo[0], perigo[2]])
	exigir(absf(linear_to_db(perigo[1] / perigo[2]) + 6.0) < 1.0, "meia tensão deixa a camada 6 dB mais baixa", "%.1f dB" % linear_to_db(perigo[1] / perigo[2]))
	exigir(perigo[3] < 0.002, "sem tensão a camada some", "%.4f" % perigo[3])
	var luta := quando(660, 0.0)
	exigir(luta >= 0.0, "o trecho muda quando o jogo pede", "combate ouvido em %.2f s" % luta)
	exigir(absf(luta - roundf(luta)) < 0.03, "o combate entra no compasso", "pedido em %.2f s e ouvido em %.2f s, com um compasso a cada 1 s" % [pedido, luta])
	var some := [nivel(220, luta + 0.1, 0.05), nivel(220, luta + 0.3, 0.05)] # uma batida dura 0,25 s
	exigir(some[0] > 0.03 and some[1] < 0.01, "o trecho anterior some em uma batida", "exploração em %.3f 0,1 s depois da troca e em %.3f aos 0,3 s" % some)
	var vitoria := quando(990, 0.0)
	var espera := vitoria - luta
	exigir(vitoria > 0.0 and absf(espera - roundf(espera)) < 0.03, "a vitória entra no compasso", "%.2f s depois do combate" % espera)
	var volta := quando(220, vitoria + 0.1) - vitoria
	exigir(absf(volta - 0.5) < 0.04, "a música volta quando a vitória acaba", "a vitória dura 0,50 s e a exploração volta %.2f s depois dela" % volta)

	tocar(_ogg("base"), _ogg("perigo"), _ogg("combate"), _ogg("base")) # sem vitória nesta parte
	trilha.calma = 1.4 # o jogo usa 6 s; aqui, menos, para o teste não demorar
	await jogar(0.2)
	var saida := 0.0
	for i in 4: # entra e sai do combate quatro vezes: 0,3 s dentro, 0,9 s fora
		estado = Trilha.Trecho.COMBATE
		await jogar(0.3)
		saida = som.size() / taxa
		estado = Trilha.Trecho.EXPLORACAO
		await jogar(0.9)
	luta = quando(660, 0.0)
	var firme := quando(220, luta + 0.5) # a exploração só pode voltar uma vez, depois da calma
	exigir(luta > 0.0 and firme < 0.0, "entrar e sair do combate não vira sirene", "combate ouvido em %.2f s, e exploração de volta em %.2f" % [luta, firme])
	informar = false # o pedido de voltar já foi feito: a trilha não depende de o jogo repetir
	await jogar(2.5)
	informar = true
	trilha.free()
	volta = quando(220, luta + 0.5) - saida
	exigir(volta > 1.4 - 0.1 and volta < 1.4 + 1.2, "a música volta à exploração depois da calma", "%.2f s depois do último combate" % volta)

	exigir(avisos.textos.is_empty(), "com BPM não há aviso", "%d avisos" % avisos.textos.size())
	# O mesmo código com WAV: sem BPM, a troca não espera. Se isto mudar em outra versão, o texto da skill muda junto.
	tocar(_wav(220, 2.0, true), _wav(330, 2.0, true), _wav(660, 2.0, true), _wav(990, 0.5, false))
	await jogar(0.4)
	pedido = som.size() / taxa
	estado = Trilha.Trecho.COMBATE
	await jogar_ate_virar(Trilha.Trecho.COMBATE)
	trilha.free()
	luta = quando(660, 0.0)
	exigir(luta - pedido < 0.2 and absf(luta - roundf(luta)) > 0.05, "com WAV a troca não espera o compasso", "pedido em %.2f s e ouvido em %.2f s" % [pedido, luta])

	exigir(avisos.textos.size() == 2, "sem BPM a trilha avisa", "%d avisos: %s" % [avisos.textos.size(), avisos.textos])

	await create_timer(0.1).timeout # o servidor de áudio ainda solta o que tocava
	print("FALHOU: " + ", ".join(falhas) if falhas else "OK")
	quit(1 if falhas else 0)
