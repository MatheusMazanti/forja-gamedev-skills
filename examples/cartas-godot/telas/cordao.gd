class_name Cordao
extends Control
## O cordão do cordel conta a regra sem palavra: a deixa do bicho à esquerda, os versos de Zefa pendurados em ordem e, na ponta direita, o verso que ele vai cantar.
## Folheto preto é do bicho; colorido é de Zefa. Dois vizinhos que rimam ganham o selo ×2.

const PECA := Vector2(88, 60)

var e := {} # o estado que a tela mostra
var lido := {} # ler_bicho() daquele estado
var previa := {} # {"nome", "rimou"} da carta marcada: o próximo folheto, ainda vazado

func _init() -> void:
	mouse_filter = MOUSE_FILTER_IGNORE

func mostrar(estado: Dictionary, do_bicho: Dictionary, carta := {}) -> void:
	e = estado
	lido = do_bicho
	previa = carta
	queue_redraw()

## Onde cai o verso k, no meio do folheto.
func lugar(k: int) -> Vector2:
	var cabem: int = maxi(e.versos.size() + (1 if previa else 0), 5)
	var x := 62.0 + k * minf(112.0, (_ponta().x - 220.0) / cabem)
	return Vector2(x, _corda(x) + 40)

func _ponta() -> Vector2: # o folheto da intenção
	return Vector2(size.x - 116, _corda(size.x - 116) + 52)

func _corda(x: float) -> float:
	return 14.0 + 26.0 * (1.0 - pow(2.0 * x / size.x - 1.0, 2.0))

func _draw() -> void:
	if not e:
		return
	var corda := PackedVector2Array()
	for k in 41:
		corda.append(Vector2(size.x * k / 40, _corda(size.x * k / 40)))
	draw_polyline(corda, Gravura.TINTA, 5, true)
	draw_polyline(corda, Color("d9b98a"), 2, true)
	for k: int in e.versos.size():
		var v: Dictionary = e.versos[k]
		_folheto(lugar(k), v.rima, v.carta, v.rimou and k > 0, 1.0)
	if previa:
		_folheto(lugar(e.versos.size()), Peleja.dados.cartas[previa.nome].rima, previa.nome, previa.rimou, 0.55)
	if e.fim == "":
		_intencao()

func _folheto(p: Vector2, rima: String, carta: String, rimou: bool, forca: float) -> void:
	var r := Rect2(p - PECA / 2, PECA)
	var fundo: Color = Tema.RIMAS[rima] if carta else Gravura.TINTA
	Gravura.folheto(self, r, Color(fundo, forca) if carta else fundo, 3)
	var letra: Color = Gravura.TINTA if carta else Tema.RIMAS[rima].lightened(0.2)
	draw_string(Tema.cartaz, Vector2(r.position.x, p.y + 5), "-" + tr("RIMA_" + rima.to_upper()).to_upper() if rima else "–", HORIZONTAL_ALIGNMENT_CENTER, PECA.x, 23, letra)
	var nome := tr("CARTA_" + carta.to_upper() if carta else "DEIXA")
	var tamanho := 12 if Tema.mede(Tema.letra, nome, 12) < PECA.x - 12 else 10
	draw_string(Tema.letra, Vector2(r.position.x, p.y + 19), nome, HORIZONTAL_ALIGNMENT_CENTER, PECA.x, tamanho, letra if carta else Gravura.PAPEL)
	_pregador(Vector2(p.x, r.position.y))
	if rimou:
		selo(self, Vector2(r.position.x - 10, r.position.y + 6), 17, Tema.SANGUE)

func _intencao() -> void:
	var p := _ponta()
	var faz: Array = Peleja.dados.inimigos[e.qual].jogadas[e.jogada]
	var tamanho := Vector2(204 if faz.any(func(x): return x.has("golpes")) else 186, 84)
	var r := Rect2(p - tamanho / 2, tamanho)
	if lido.rimou: # o último verso de Zefa rima com o dele: aviso em vermelho, antes de acontecer
		draw_rect(r.grow(7), Tema.SANGUE)
	Gravura.folheto(self, r, Gravura.TINTA, 3)
	draw_rect(r.grow(-5), Color(Gravura.PAPEL, 0.7), false, 1.5)
	var chapa := Rect2(r.position + Vector2(10, 12), Vector2(78, 60))
	draw_rect(chapa, Tema.RIMAS[e.rima])
	draw_string(Tema.cartaz, Vector2(chapa.position.x, chapa.get_center().y + 9), "-" + tr("RIMA_" + e.rima.to_upper()).to_upper(), HORIZONTAL_ALIGNMENT_CENTER, chapa.size.x, 23, Gravura.TINTA)
	var alto := 60.0 / faz.size()
	for k in faz.size():
		var y := chapa.position.y + alto * (k + 0.5)
		var grande := 34 if faz.size() == 1 else 25
		draw_set_transform(Vector2(chapa.end.x + 24, y), 0, Vector2.ONE * (1.25 if faz.size() == 1 else 0.95))
		Gravura.desenhar(self, Gravura.dados.sinais[faz[k].tipo], [Gravura.PAPEL])
		draw_set_transform(Vector2.ZERO)
		var texto := str(lido.n[k]) + (" ×%d" % faz[k].golpes if faz[k].has("golpes") else "")
		draw_string(Tema.cartaz, Vector2(chapa.end.x + 44, y + grande * 0.36), texto, HORIZONTAL_ALIGNMENT_LEFT, -1, grande, Color("ff8a70") if lido.rimou else Gravura.PAPEL)
	_pregador(Vector2(p.x - 60, r.position.y))
	_pregador(Vector2(p.x + 60, r.position.y))
	if lido.rimou:
		selo(self, r.position + Vector2(-8, 14), 22, Tema.SANGUE)
		var largo := Tema.mede(Tema.cartaz, tr("ELE_RIMA"), 14) + 16
		var tira := Rect2(size.x - largo - 14, r.end.y + 12, largo, 24)
		draw_rect(tira, Tema.SANGUE)
		draw_string(Tema.cartaz, tira.position + Vector2(8, 17), tr("ELE_RIMA"), HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Gravura.PAPEL)

func _pregador(p: Vector2) -> void:
	Gravura.massa(self, PackedVector2Array([p + Vector2(-5, -13), p + Vector2(5, -13), p + Vector2(4, 9), p + Vector2(-4, 9)]), Color("d9b98a"), 2)
	draw_line(p + Vector2(-5, -3), p + Vector2(5, -3), Gravura.TINTA, 2)

## O carimbo ×2.
static func selo(c: CanvasItem, p: Vector2, raio: float, cor: Color) -> void:
	var pts := PackedVector2Array()
	for k in 24:
		pts.append(p + Vector2.from_angle(TAU * k / 24) * raio * (1.0 if k % 2 else 1.22))
	Gravura.massa(c, pts, cor, 2)
	c.draw_string(Tema.cartaz, p + Vector2(-raio, raio * 0.38), "×2", HORIZONTAL_ALIGNMENT_CENTER, raio * 2, int(raio * 1.05), Gravura.PAPEL)
