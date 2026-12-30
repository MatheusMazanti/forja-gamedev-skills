class_name Gravura
extends RefCounted
## Xilogravura por código. Um desenho é uma lista de linhas [ferramenta, cor, "x y x y...", ajustes]:
##   massa   [contorno]            curva fechada que passa pelos pontos, com a borda um pouco torta, como tábua cortada à mão
##   corte   [contorno]            o mesmo, com os cantos vivos
##   traco   [grossura]            linha de grossura igual
##   fio     [grossura]            linha que afina nas pontas: cabelo, rabo, fumaça
##   talhos  [quantos, comprimento, ângulo, grossura]   goivadas ao longo de uma curva: pena, pelo, sombra
##   raios   [quantos, de, até, grossura, achatado]     goivadas em volta de cada ponto; achatado menor que 1 deita o círculo
##   bola    [raio, contorno]
## A cor é um número: 0 tinta, 1 papel, e 2 em diante são as do desenho.

## Os desenhos estão em dados/gravuras.json. Figura: o zero fica no chão, entre os pés. Carta: caixa de 130 por 92, com o zero no meio.

const TINTA := Color("1c1411")
const PAPEL := Color("f6e7c8")

static var dados: Dictionary = Peleja.ler_json("res://dados/gravuras.json")

static func figura(c: CanvasItem, nome: String) -> void:
	desenhar(c, dados.figuras[nome].faz, dados.figuras[nome].cores.map(func(h): return Color(h)))

static func desenhar(c: CanvasItem, desenho: Array, cores: Array = []) -> void:
	var paleta := [TINTA, PAPEL] + cores
	for d: Array in desenho:
		var cor: Color = paleta[d[1]]
		var pts := pontos(d[2])
		var a: Array = d.slice(3) + [0, 0, 0, 0, 1.0].slice(d.size() - 3)
		match d[0]:
			"massa": massa(c, torta(curva(pts, true)), cor, a[0])
			"corte": massa(c, pts, cor, a[0])
			"traco": c.draw_polyline(curva(pts), cor, a[0], true)
			"fio": fio(c, curva(pts), cor, a[0])
			"talhos": talhos(c, curva(pts), cor, a[0], a[1], deg_to_rad(a[2]), a[3])
			"raios":
				for p in pts:
					for k: int in a[0]:
						var v := Vector2.from_angle(TAU * k / a[0]) * Vector2(1, a[4])
						talho(c, p + v * a[1], p + v * a[2], a[3], cor)
			"bola":
				for p in pts:
					if a[1]:
						c.draw_circle(p, a[0] + a[1], TINTA, true, -1.0, true)
					c.draw_circle(p, a[0], cor, true, -1.0, true)

static func pontos(texto: String) -> PackedVector2Array:
	var n := texto.split_floats(" ", false)
	var pts := PackedVector2Array()
	for i in range(0, n.size() - 1, 2):
		pts.append(Vector2(n[i], n[i + 1]))
	return pts

## Curva que passa por todos os pontos.
static func curva(pts: PackedVector2Array, fechada := false) -> PackedVector2Array:
	var n := pts.size()
	var saida := PackedVector2Array()
	for i in n if fechada else n - 1:
		var antes := pts[posmod(i - 1, n)] if fechada else pts[maxi(i - 1, 0)]
		var depois := pts[(i + 2) % n] if fechada else pts[mini(i + 2, n - 1)]
		for k in 6:
			saida.append(pts[i].cubic_interpolate(pts[(i + 1) % n], antes, depois, k / 6.0))
	if not fechada:
		saida.append(pts[-1])
	return saida

static func torta(pts: PackedVector2Array) -> PackedVector2Array:
	var quanto := minf(0.7, pts[0].distance_to(pts[pts.size() >> 1]) * 0.012) # olho e boca são pequenos: ali a goiva não treme
	for i in pts.size():
		pts[i] += Vector2(sin(pts[i].x * 7.1 + i * 2.3), sin(pts[i].y * 5.7 + i * 1.9)) * quanto
	return pts

## O polígono do Godot não tem borda suave no Compatibility: a linha da mesma cor em volta dá o acabamento.
static func massa(c: CanvasItem, pts: PackedVector2Array, cor: Color, contorno := 0.0) -> void:
	var volta := pts.duplicate()
	volta.append(pts[0])
	volta.append(pts[1])
	if contorno > 0:
		c.draw_polyline(volta, TINTA, contorno * 2.0, true)
	c.draw_colored_polygon(pts, cor)
	c.draw_polyline(volta, cor, 1.4, true)

## Uma goivada: fina nas pontas, grossa no meio.
static func talho(c: CanvasItem, de: Vector2, ate: Vector2, grossura: float, cor: Color) -> void:
	var lado := (ate - de).orthogonal().normalized() * grossura * 0.5
	var meio := de.lerp(ate, 0.4)
	massa(c, PackedVector2Array([de, meio + lado, ate, meio - lado]), cor)

static func talhos(c: CanvasItem, pts: PackedVector2Array, cor: Color, quantos: int, comprimento: float, angulo: float, grossura: float) -> void:
	for k in quantos:
		var onde := (k + 0.5) / quantos * (pts.size() - 1)
		var i := mini(int(onde), pts.size() - 2)
		var p := pts[i].lerp(pts[i + 1], onde - i)
		var rumo := (pts[i + 1] - pts[i]).normalized().rotated(angulo)
		talho(c, p, p + rumo * comprimento * (0.8 + 0.2 * sin(k * 4.1)), grossura, cor)

static func fio(c: CanvasItem, pts: PackedVector2Array, cor: Color, grossura: float) -> void:
	var n := pts.size()
	var ida := PackedVector2Array()
	var volta := PackedVector2Array()
	for i in n:
		var rumo := (pts[mini(i + 1, n - 1)] - pts[maxi(i - 1, 0)]).orthogonal().normalized()
		var meia := grossura * 0.5 * sqrt(sin(PI * (i + 0.4) / n))
		ida.append(pts[i] + rumo * meia)
		volta.append(pts[i] - rumo * meia)
	volta.reverse()
	massa(c, ida + volta, cor)

## Moldura de folheto: o papel, a borda grossa e o filete.
static func folheto(c: CanvasItem, r: Rect2, papel: Color, borda := 4.0) -> void:
	massa(c, _cantos(r), TINTA)
	massa(c, _cantos(r.grow(-borda)), papel)
	quadro(c, r.grow(-borda - 3), TINTA, 1.4)

static func quadro(c: CanvasItem, r: Rect2, cor: Color, grossura: float) -> void:
	var pts := _cantos(r)
	c.draw_polyline(pts + pts.slice(0, 2), cor, grossura, true)

static func _cantos(r: Rect2) -> PackedVector2Array:
	return [r.position, Vector2(r.end.x, r.position.y), r.end, Vector2(r.position.x, r.end.y)]
