class_name Cenario
extends Control
## O fundo de cada luta: papel colorido, sol em talhos, serra, mandacarus e o chão de tinta. Só tons do próprio papel, para o bicho saltar na frente.

var luta := 0
var chao := 426.0 # onde os bonecos pisam

func _init() -> void:
	mouse_filter = MOUSE_FILTER_IGNORE
	resized.connect(queue_redraw)

func _draw() -> void:
	var papel := Tema.PAPEIS[luta]
	var sorte := RandomNumberGenerator.new() # enfeite tem sorteio próprio: não mexe na sorte da peleja
	sorte.seed = luta + 3
	draw_rect(Rect2(Vector2.ZERO, size), papel)
	var meio := Vector2(size.x * 0.5, chao - 46)
	for k in 36:
		var v := Vector2.from_angle(TAU * k / 36)
		Gravura.talho(self, meio + v * 120, meio + v * size.x * 0.62, 46, papel.lightened(0.14))
	Gravura.massa(self, _roda(meio, 96), papel.lightened(0.42))
	Gravura.talhos(self, _roda(meio, 78), papel.darkened(0.12), 40, 14, PI / 2, 4)
	for camada in 2:
		var cor := papel.darkened(0.16 + 0.13 * camada)
		var serra := PackedVector2Array([Vector2(-20, chao + 30)])
		for x in range(-20, int(size.x) + 90, 90):
			serra.append(Vector2(x, chao - 12 - 34 * (1 - camada) - sorte.randf_range(0, 62) * absf(x / size.x - 0.5) * 2.2))
		var crista := Gravura.curva(serra.slice(1))
		serra = crista.duplicate()
		serra.append(Vector2(size.x + 80, chao + 30))
		serra.append(Vector2(-20, chao + 30))
		Gravura.massa(self, serra, cor)
		Gravura.talhos(self, crista, papel.lightened(0.1), int(size.x / 26), 22, 1.9, 3.5)
	for x in [0.045, 0.40, 0.60, 0.955]:
		_mandacaru(Vector2(size.x * x + sorte.randf_range(-14, 14), chao + 6), sorte.randf_range(0.62, 1.0) * (1.0 if absf(x - 0.5) > 0.3 else 0.55), papel.darkened(0.42), papel)
	var terra := PackedVector2Array([Vector2(-10, size.y + 10)])
	for x in range(-10, int(size.x) + 40, 34):
		terra.append(Vector2(x, chao + sorte.randf_range(-3, 3)))
	terra.append(Vector2(size.x + 40, size.y + 10))
	Gravura.massa(self, terra, Gravura.TINTA)
	for k in int(size.x / 7): # talhos soltos no chão, mais raros para baixo
		var p := Vector2(sorte.randf() * size.x, chao + 8 + pow(sorte.randf(), 1.7) * (size.y - chao))
		Gravura.talho(self, p, p + Vector2(sorte.randf_range(14, 44), sorte.randf_range(-2, 2)), 2.6, Color(papel, 0.34))

func _roda(centro: Vector2, raio: float) -> PackedVector2Array:
	var pts := PackedVector2Array()
	for k in 48:
		pts.append(centro + Vector2.from_angle(TAU * k / 48) * raio)
	return pts

func _mandacaru(pe: Vector2, escala: float, cor: Color, papel: Color) -> void:
	draw_set_transform(pe, 0, Vector2.ONE * escala)
	Gravura.desenhar(self, [
		["traco", 2, "0 0 0 -150", 26], ["bola", 2, "0 -150", 13],
		["traco", 2, "0 -56 -34 -62 -38 -108", 19], ["bola", 2, "-38 -108", 9.5],
		["traco", 2, "0 -80 32 -86 36 -128", 19], ["bola", 2, "36 -128", 9.5],
		["talhos", 3, "0 -6 0 -152", 11, 8, 40, 3], ["talhos", 3, "-37 -74 -38 -110", 4, 7, 40, 3], ["talhos", 3, "35 -94 36 -128", 4, 7, 40, 3],
	], [cor, papel])
	draw_set_transform(Vector2.ZERO)
