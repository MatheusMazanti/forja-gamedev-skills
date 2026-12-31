class_name Robos
extends RefCounted
## Três jogadores de mentira. Cada um é uma função: recebe a peleja e devolve o lugar da carta na mão, ou -1 para calar.

## O simples: canta a carta que brilha. Se nenhuma brilha, a primeira que o fôlego paga. Nunca olha o que o bicho vai fazer.
static func simples(p: Peleja) -> int:
	var primeira := -1
	for i in p.e.mao.size():
		if p.pode(i):
			if p.ler(p.e.mao[i]).rimou:
				return i
			if primeira < 0 and p.e.cartas[p.e.mao[i]] != "no":
				primeira = i
	return primeira

## O bom: experimenta as ordens do turno em uma cópia, conta a resposta do bicho e canta a primeira carta da melhor ordem.
static func bom(p: Peleja) -> int:
	return _pensar(p, 2)

## O médio: olha a intenção do bicho, mas pensa em uma carta por vez.
static func medio(p: Peleja) -> int:
	return _pensar(p, 1)

static func _pensar(p: Peleja, fundo: int) -> int:
	var c := p.copia()
	c.e.compra = c._embaralhar(c.e.compra) # ele sabe o que tem no baralho, e não a ordem
	return _melhor(c, fundo, [240])[1]

static func _melhor(p: Peleja, fundo: int, resta: Array) -> Array:
	var melhor := [_nota(p), -1]
	var vistas := {}
	for i in p.e.mao.size():
		var nome: String = p.e.cartas[p.e.mao[i]]
		if p.e.fim != "" or vistas.has(nome) or not p.pode(i) or resta[0] <= 0:
			continue
		vistas[nome] = true
		resta[0] -= 1
		var q := p.copia()
		q.jogar(i)
		var nota: float = _melhor(q, fundo - 1, resta)[0] if fundo > 1 else _nota(q)
		if nota > melhor[0]:
			melhor = [nota, i]
	return melhor

static func _nota(p: Peleja) -> float:
	if p.e.fim == "zefa":
		return 1000.0 + p.e.zefa.vida
	var q := p.copia()
	q.vez_do_bicho()
	if q.e.fim == "bicho":
		return -1000.0 - q.e.bicho.vida
	return 1.4 * q.e.zefa.vida - q.e.bicho.vida - 3.0 * q.e.bicho.forca - 2.0 * (q.e.cartas.size() - p.e.cartas.size()) - 0.3 * (q.e.bicho.defesa)

## Joga a corrida inteira e confere as regras a cada passo.
static func correr(semente: int, robo: Callable, limite: int) -> Dictionary:
	var j := Jornada.nova(semente)
	var erro := ""
	while erro == "" and j.e.fase in ["luta", "premio"]:
		passo(j, robo)
		erro = conferir(j.peleja.e, limite)
	return {"semente": semente, "erro": erro, "turnos": j.e.turnos, "vencidas": j.e.luta + int(j.e.fase == "vitoria")}

## O que nunca pode acontecer.
static func conferir(e: Dictionary, limite: int) -> String:
	var todas: Array = e.compra + e.mao + e.descarte + e.fora
	todas.sort()
	if todas != range(e.cartas.size()):
		return "carta sumiu ou apareceu duas vezes"
	for corpo: Dictionary in [e.zefa, e.bicho]:
		if corpo.vida < 0 or corpo.vida > corpo.max or corpo.defesa < 0:
			return "vida ou defesa fora da faixa"
	if e.folego < 0 or e.mao.size() > Peleja.dados.zefa.limite:
		return "fôlego negativo ou mão grande demais"
	return "luta sem fim" if e.turno > limite else ""

## Um comando só: uma carta, calar, ou um prêmio.
static func passo(j: Jornada, robo: Callable) -> void:
	j.peleja.mudo = true
	if j.e.fase == "premio":
		if robo != simples and j.e.vida <= 18:
			j.cafe()
		else:
			j.pegar(j.e.ofertas[Peleja.sortear(j.e) % 3])
	elif j.peleja.e.fim != "":
		j.acabou_a_luta()
	else:
		var i: int = robo.call(j.peleja)
		if i < 0:
			j.peleja.passar()
		else:
			j.peleja.jogar(i)
