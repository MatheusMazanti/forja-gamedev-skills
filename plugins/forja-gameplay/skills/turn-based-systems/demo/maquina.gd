class_name Maquina
extends RefCounted
## O adversário simples: experimenta as jogadas em uma cópia, desfaz e fica com a melhor.

## Cópia para a máquina pensar: a mão do adversário e a ordem dos baralhos são trocadas por outras possíveis. Sem isto, ela joga vendo as cartas.
static func sem_segredo(mesa, lado: String):
	var m = mesa.copia()
	m.e.sorte = 1 # nem a sorte de verdade ela conhece
	for u in m.e.unidades.values():
		var mao: int = 0 if u.lado == lado else u.mao.size()
		var tudo: Array = u.compra + u.mao.slice(0, mao)
		tudo.sort() # em ordem antes: senão a ordem de verdade vaza
		tudo = m.embaralhar(tudo)
		if mao > 0:
			u.mao = tudo.slice(0, mao)
		u.compra = tudo.slice(mao)
	m.limpar()
	return m

## Quanto a situação vale para um lado. É aqui que se dá personalidade: um tipo pesa mais a própria vida, outro a distância.
static func avaliar(m, lado: String) -> float:
	if m.e.fim != "":
		return 1000.0 if m.e.fim == lado else -1000.0
	var nota := 0
	for u in m.vivos():
		var vale: int = 20 + 3 * u.vida + u.bloqueio
		for nome in m.dados.estados:
			vale -= 3 * m.dados.estados[nome].get("dano", 1) * u[nome]
		nota += vale if u.lado == lado else -vale
		if m.grade != null and u.lado == lado:
			nota -= 3 * m.inimigos(u).map(func(x): return m.grade.distancia(u.em, x.em)).min()
	return nota

## O melhor comando de quem tem a vez. Olha 2 jogadas do próprio turno, pela média dos resultados, e supõe que o adversário escolhe a pior reação.
## O limite é em jogadas testadas, e não em tempo: com relógio, a mesma partida daria outra em uma máquina lenta.
static func pensar(mesa, fundo := 2, largura := 6, folego := 4000) -> Dictionary:
	var dito: Dictionary = mesa.anunciado()
	if dito: # quem mostrou a intenção faz o que mostrou
		return dito
	var eu: String = mesa.lado_da_vez()
	return _melhor(sem_segredo(mesa, eu), eu, fundo, largura, [folego])[0]

## [comando, nota]. resta_folego é um Array de um número, para a conta valer em todas as chamadas.
static func _melhor(m, eu: String, resta: int, largura: int, resta_folego: Array) -> Array:
	var meu: bool = m.lado_da_vez() == eu
	if m.e.fim != "" or resta == 0 or resta_folego[0] < 0 or (not meu and not m.e.espera):
		return [{}, avaliar(m, eu)]
	var sinal := 1.0 if meu else -1.0
	var lista: Array = []
	for cmd in m.comandos():
		lista.append({"cmd": cmd, "i": lista.size(), "nota": _media(m, cmd, avaliar.bind(m, eu), resta_folego)})
	lista.sort_custom(func(a, b): return sinal * a.nota > sinal * b.nota or (a.nota == b.nota and a.i < b.i))
	lista = lista.slice(0, largura)
	var melhor: Dictionary = {}
	for x in lista:
		if resta > 1 and x.cmd.tipo != "passar":
			x.nota = _media(m, x.cmd, func(): return _melhor(m, eu, resta - 1, largura, resta_folego)[1], resta_folego)
		if not melhor or sinal * (x.nota - melhor.nota) > 1e-9: # empate fica com o primeiro, e passar vem antes de andar à toa
			melhor = x
	return [melhor.cmd, melhor.nota]

static func _media(m, cmd: Dictionary, nota: Callable, resta_folego: Array) -> float:
	var soma := 0.0
	var pesos := 0.0
	for ramo in m.ramos(cmd, nota, 64):
		resta_folego[0] -= 1
		soma += ramo.peso * ramo.valor
		pesos += ramo.peso
	return soma / pesos
