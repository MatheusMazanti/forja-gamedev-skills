class_name Peleja
extends RefCounted
## As regras de uma luta, sem tela. Uma ideia só: rimou com o verso anterior, dobrou. Vale para Zefa e vale para o bicho.
## O estado (e) só tem número, texto e lista. Por isso salvar é gravar e, e prever é copiar e jogar na cópia.

const RIMAS: Array[String] = ["a", "b", "c"]
const CORPO := {"vida": 0, "max": 0, "defesa": 0, "forca": 0, "medo": 0, "marca": 0}

static var dados: Dictionary = ler_json("res://dados/jogo.json")

var e: Dictionary
var fatos: Array[Dictionary] = [] # o que aconteceu, na ordem, para a tela contar. A regra já terminou quando o primeiro toca
var mudo := false # a prévia e os robôs não contam nada

static func nova(qual: int, baralho: Array, vida: int, semente: int) -> Peleja:
	var p := Peleja.new()
	var b: int = dados.inimigos[qual].vida
	p.e = {
		"qual": qual, "sorte": semente, "turno": 0, "fim": "", "folego": 0, "rimas": 0,
		"cartas": baralho.duplicate(), "compra": [], "mao": [], "descarte": [], "fora": [], # cartas[n] é o nome da cópia n; as pilhas guardam o n
		"versos": [], "jogada": 0, "rima": "", # os versos do turno, a começar pela deixa do bicho; e o que ele vai cantar
		"zefa": CORPO.merged({"vida": vida, "max": dados.zefa.vida}, true), "bicho": CORPO.merged({"vida": b, "max": b}, true),
	}
	p.e.compra = p._embaralhar(range(baralho.size()))
	p._tramar()
	p._abrir_turno()
	var abre: int = p.e.mao[sortear(p.e) % p.e.mao.size()] # a primeira deixa sempre rima com alguma carta da mão
	p.e.versos = [{"carta": "", "rima": p.carta(abre).rima, "rimou": false}]
	p._contar("turno")
	return p

static func aberta(estado: Dictionary) -> Peleja:
	var p := Peleja.new()
	p.e = estado
	return p

func copia() -> Peleja:
	var p := aberta(e.duplicate(true))
	p.mudo = true
	return p

func carta(n: int) -> Dictionary:
	return dados.cartas[e.cartas[n]]

## Rima quem termina igual ao verso anterior. A mesma palavra não vale: facão com facão não é rima.
func rima(nome: String, som: String) -> bool:
	return som != "" and e.versos[-1].rima == som and e.versos[-1].carta != nome

## Os números da carta se ela for cantada agora. A tela mostra isto, e jogar() faz exatamente isto.
func ler(n: int) -> Dictionary:
	return _conta(carta(n).faz, rima(e.cartas[n], carta(n).rima), e.zefa, e.bicho)

## O mesmo para o bicho, supondo que Zefa pare no último verso do cordão.
func ler_bicho() -> Dictionary:
	return _conta(dados.inimigos[e.qual].jogadas[e.jogada], rima("", e.rima), e.bicho, e.zefa)

func _conta(faz: Array, rimou: bool, de: Dictionary, em: Dictionary) -> Dictionary:
	var ns := []
	for x: Dictionary in faz:
		var n: int = x.n * (e.versos.size() if x.has("por_verso") else 1)
		if x.tipo == "dano":
			n = maxi(0, n + de.forca + em.marca - de.medo)
		ns.append(n * 2 if rimou else n)
	return {"rimou": rimou, "n": ns}

func pode(i: int) -> bool:
	return e.fim == "" and i >= 0 and i < e.mao.size() and carta(e.mao[i]).custo <= e.folego

## Canta a carta que está no lugar i da mão.
func jogar(i: int) -> void:
	if not pode(i):
		return
	var n: int = e.mao[i]
	var c := carta(n)
	var lido := ler(n)
	e.folego -= c.custo
	e.mao.remove_at(i)
	e.rimas += int(lido.rimou)
	e.versos.append({"carta": e.cartas[n], "rima": c.rima, "rimou": lido.rimou})
	_contar("verso", {"quem": "zefa", "n": n, "rimou": lido.rimou})
	_efeitos(c.faz, lido.n, "zefa", "bicho")
	e[&"fora" if c.has("some") else &"descarte"].append(n) # só depois do efeito: senão "compre 2" traria a própria carta

## Zefa cala, o bicho canta, e a deixa dele abre o turno seguinte.
func passar() -> void:
	if e.fim != "":
		return
	e.descarte.append_array(e.mao)
	e.mao = []
	_contar("largou")
	vez_do_bicho()
	if e.fim == "":
		_abrir_turno()
		_contar("turno")

func vez_do_bicho() -> void:
	var jogadas: Array = dados.inimigos[e.qual].jogadas
	var lido := ler_bicho()
	e.bicho.defesa = 0
	e.bicho.marca = 0
	e.versos.append({"carta": "", "rima": e.rima, "rimou": lido.rimou})
	_contar("verso", {"quem": "bicho", "rimou": lido.rimou})
	_efeitos(jogadas[e.jogada], lido.n, "bicho", "zefa")
	e.bicho.medo = 0
	var deixa: Dictionary = e.versos[-1]
	e.jogada = (e.jogada + 1) % jogadas.size()
	_tramar()
	e.versos = [deixa]

## Quanto de vida Zefa perde se calar agora. É a vez do bicho de verdade, jogada em uma cópia.
func ameaca() -> int:
	var p := copia()
	p.vez_do_bicho()
	return e.zefa.vida - p.e.zefa.vida

func _abrir_turno() -> void:
	e.turno += 1
	e.zefa.defesa = 0
	e.folego = dados.zefa.folego
	_comprar(dados.zefa.mao)

## Em que rima o bicho canta a seguir. Quem "escuta" usa contra Zefa a rima que ela mais cantou no turno.
func _tramar() -> void:
	e.rima = RIMAS[sortear(e) % RIMAS.size()]
	if dados.inimigos[e.qual].has("escuta"):
		var vezes := {}
		for v: Dictionary in e.versos:
			if v.carta != "" and v.rima != "": # só os dela, e nó não é rima
				vezes[v.rima] = vezes.get(v.rima, 0) + 1
				if vezes[v.rima] >= vezes.values().max():
					e.rima = v.rima

func _efeitos(faz: Array, ns: Array, quem: String, outro: String) -> void:
	for k in faz.size():
		for golpe: int in faz[k].get("golpes", 1):
			if e.fim == "":
				_efeito(faz[k].tipo, ns[k], quem, outro)

func _efeito(tipo: String, n: int, quem: String, outro: String) -> void:
	var de: Dictionary = e[quem]
	var em: Dictionary = e[outro]
	match tipo:
		"dano":
			var seguro := mini(em.defesa, n)
			var perdeu := mini(em.vida, n - seguro)
			em.defesa -= seguro
			em.vida -= perdeu
			if em.vida == 0:
				e.fim = quem
			_contar("dano", {"quem": outro, "n": perdeu, "seguro": seguro})
			return
		"defesa", "forca": de[tipo] += n
		"medo", "marca": em[tipo] += n
		"cura": de.vida = mini(de.max, de.vida + n)
		"folego": e.folego += n
		"comprar": _comprar(n)
		"no":
			for k in n:
				e.descarte.append(e.cartas.size())
				e.cartas.append("no")
	_contar(tipo, {"quem": outro if tipo in ["medo", "marca", "no"] else quem, "n": n})

func _comprar(quantas: int) -> void:
	for k in quantas:
		if e.compra.is_empty():
			e.compra = _embaralhar(e.descarte)
			e.descarte = []
		if e.compra.is_empty() or e.mao.size() >= dados.zefa.limite:
			return
		e.mao.append(e.compra.pop_back())

func _contar(tipo: String, mais := {}) -> void:
	if not mudo:
		fatos.append({"tipo": tipo, "e": e.duplicate(true)}.merged(mais)) # cada fato leva o estado daquele instante: a tela nunca lê o futuro

## O sorteio do jogo (mulberry32). O gerador é um número dentro do estado: fechar e abrir não muda a próxima carta.
static func sortear(estado: Dictionary) -> int:
	estado.sorte = (estado.sorte + 0x6D2B79F5) & 0xFFFFFFFF
	var s: int = estado.sorte
	var t := ((s ^ (s >> 15)) * (1 | s)) & 0xFFFFFFFF
	t = ((t + (t ^ (t >> 7)) * (61 | t)) & 0xFFFFFFFF) ^ t
	return t ^ (t >> 14)

func _embaralhar(lista: Array) -> Array: # e não Array.shuffle(), que usa a sorte global e não repete
	var c := lista.duplicate()
	for i in range(c.size() - 1, 0, -1):
		var k := sortear(e) % (i + 1)
		var guarda: int = c[i]
		c[i] = c[k]
		c[k] = guarda
	return c

static func ler_json(caminho: String) -> Dictionary:
	return inteiros(JSON.parse_string(FileAccess.get_file_as_string(caminho)))

## O JSON do Godot devolve 5.0 no lugar de 5, e 5.0 não serve de índice. Os dados e o save passam por aqui.
static func inteiros(x: Variant) -> Variant:
	if x is float:
		return int(x) if x == int(x) else x
	if x is Array:
		return x.map(inteiros)
	if x is Dictionary:
		for k: String in x:
			x[k] = inteiros(x[k])
	return x
