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
		FileAccess.open(AJUSTES, FileAccess.WRITE).store_string(texto)
	OS.execute(OS.get_executable_path(), ["--headless", "--path", ProjectSettings.globalize_path("res://"), "--import"])
	return ResourceLoader.load("res://demo/base.ogg", "", ResourceLoader.CACHE_MODE_IGNORE) as AudioStreamOggVorbis

func _initialize() -> void:
	var avisos := Avisos.new()
	OS.add_logger(avisos)
	var cru := importar(false)
	var pronto := importar(true)
	exigir(cru.bpm == 0.0 and not cru.loop and pronto.bpm == 120.0 and pronto.beat_count == 32 and pronto.bar_beats == 4 and pronto.loop,
		"as linhas do .import chegam ao arquivo que o jogo carrega", "BPM %.0f, %d batidas, compasso de %d, loop %s; sem elas, BPM %.0f" % [pronto.bpm, pronto.beat_count, pronto.bar_beats, pronto.loop, cru.bpm])

	captura.buffer_length = 2.0
	AudioServer.add_bus_effect(0, captura)
	taxa = AudioServer.get_mix_rate()
	await process_frame # em _initialize a árvore ainda não está ativa

	tocar(_ogg("base"), _ogg("perigo"), _ogg("combate"), _wav(990, 0.5, false))
	await jogar(0.2)
	trilha.ajustar_tensao(1.0)
	await jogar(0.3)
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
	var antes := nivel(330, 0.05, 0.1)
	var depois := nivel(330, 0.35, 0.1)
	exigir(antes < 0.002 and depois > 0.05, "a camada de perigo entra com a tensão", "de %.4f para %.4f" % [antes, depois])
	var luta := quando(660, 0.0)
	exigir(luta >= 0.0, "o trecho muda quando o jogo pede", "combate ouvido em %.2f s" % luta)
	exigir(absf(luta - roundf(luta)) < 0.03, "o combate entra no compasso", "pedido em 0,5 s e ouvido em %.2f s, com um compasso a cada 1 s" % luta)
	var vitoria := quando(990, 0.0)
	var espera := vitoria - luta
	exigir(vitoria > 0.0 and absf(espera - roundf(espera)) < 0.03, "a vitória entra no compasso", "%.2f s depois do combate" % espera)
	var volta := quando(220, vitoria + 0.1) - vitoria
	exigir(absf(volta - 0.5) < 0.04, "a música volta quando a vitória acaba", "a vitória dura 0,50 s e a exploração volta %.2f s depois dela" % volta)

	exigir(avisos.textos.is_empty(), "com BPM não há aviso", "%d avisos" % avisos.textos.size())
	# O mesmo código com WAV: sem BPM, a troca não espera. Se isto mudar em outra versão, o texto da skill muda junto.
	tocar(_wav(220, 2.0, true), _wav(330, 2.0, true), _wav(660, 2.0, true), _wav(990, 0.5, false))
	await jogar(0.4)
	estado = Trilha.Trecho.COMBATE
	await jogar_ate_virar(Trilha.Trecho.COMBATE)
	trilha.free()
	luta = quando(660, 0.0)
	exigir(luta > 0.3 and luta < 0.7, "com WAV a troca não espera o compasso", "pedido em 0,4 s e ouvido em %.2f s" % luta)

	exigir(avisos.textos.size() == 2, "sem BPM a trilha avisa", "%d avisos: %s" % [avisos.textos.size(), avisos.textos])

	await create_timer(0.1).timeout # o servidor de áudio ainda solta o que tocava
	print("FALHOU: " + ", ".join(falhas) if falhas else "OK")
	quit(1 if falhas else 0)
