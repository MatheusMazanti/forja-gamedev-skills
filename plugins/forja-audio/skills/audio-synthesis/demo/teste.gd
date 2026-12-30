extends SceneTree
# mede: som
# Grava o que sai do barramento Master e mede a nota de cada moeda.

const Moeda := preload("moeda.gd")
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

func _initialize() -> void:
	AudioServer.add_bus_effect(0, captura)
	await process_frame # em _initialize a árvore ainda não está ativa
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
	await create_timer(0.1).timeout # o servidor de áudio ainda solta o que tocava
	print("FALHOU: " + ", ".join(falhas) if falhas else "OK")
	quit(1 if falhas else 0)
