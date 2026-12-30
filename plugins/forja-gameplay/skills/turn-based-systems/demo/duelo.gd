class_name Duelo
extends RefCounted
## As regras e o estado (e) de uma luta de cartas contra um inimigo só, sem tela. É a versão pequena da Mesa: sem mapa, reação nem desfazer.
## O estado só tem Dictionary, Array, int e String: salvar é gravar e, e prever é jogar em uma cópia.

const ZERADO := {"vida": 0, "max": 0, "bloqueio": 0, "energia": 0}

var dados: Dictionary
var e: Dictionary
var fatos: Array[Dictionary] = [] # o que aconteceu, para a tela contar: ela tira do começo
var batidas: Array[int] = [] # os golpes da última vez do inimigo
var mudo := false # a cópia da prévia não conta nada

func _init(uns_dados: Dictionary, estado := {}) -> void:
	dados = uns_dados
	e = estado

## Da segunda luta em diante, passe a vida que sobrou e o baralho de agora.
static func novo(uns_dados: Dictionary, inimigo: String, semente: int, vida: int = uns_dados.heroi.vida, baralho: Array = uns_dados.heroi.baralho):
	var d = new(uns_dados)
	var corpo := func(maximo: int, tem: int) -> Dictionary:
		var c := ZERADO.merged({"vida": tem, "max": maximo}, true)
		for nome: String in uns_dados.estados:
			c[nome] = 0
		return c
	var dele: int = uns_dados.inimigos[inimigo].vida
	d.e = {"inimigo": inimigo, "sorte": semente & 0xFFFFFFFF, "turno": 0, "fim": "", "cartas": baralho.duplicate(), "compra": [], "mao": [], "descarte": [], "exilio": [], "plano": 0, "intencao": "", "heroi": corpo.call(uns_dados.heroi.vida, vida), "monstro": corpo.call(dele, dele)}
	d.e.compra = d.embaralhar(range(baralho.size())) # cartas[n] é o nome da cópia n, e as pilhas guardam o n: duas iguais não se confundem
	d.planejar()
	d.abrir_turno()
	return d

func copia():
	var d = get_script().new(dados, e.duplicate(true))
	d.mudo = true
	return d

func carta(n: int) -> Dictionary:
	return dados.acoes[e.cartas[n]]

## "" ou o motivo, para a tela explicar. n é o número da cópia, e não o lugar dela na mão.
func pode(n: int) -> String:
	if e.fim != "":
		return "fim"
	if not e.mao.has(n):
		return "mao"
	return "energia" if carta(n).custo > e.heroi.energia else ""

func jogar(n: int) -> String:
	var motivo := pode(n)
	if motivo != "":
		return motivo
	e.heroi.energia -= carta(n).custo
	e.mao.erase(n)
	contar("jogou", {"carta": n})
	efeitos(carta(n), "heroi", "monstro")
	(e.exilio if carta(n).get("exila", false) else e.descarte).append(n) # só depois do efeito: senão "compre 1" traria a própria carta
	contar("guardou", {"carta": n})
	return ""

func passar() -> void:
	if e.fim != "":
		return
	e.descarte.append_array(e.mao)
	e.mao = []
	contar("largou")
	fim_da_vez("heroi")
	if e.fim == "":
		vez_do_monstro()
	if e.fim == "":
		abrir_turno()

# trecho: intencao
## Decide a próxima jogada do inimigo e guarda o NOME dela. O número nunca é guardado: ele sai de anuncio(), com o jogo de agora.
func planejar() -> void:
	var plano: Array = dados.inimigos[e.inimigo].plano # roda em ordem; uma lista dentro dele é sorteio
	var passo: Variant = plano[e.plano % plano.size()]
	var opcoes: Array = passo if passo is Array else [passo]
	e.plano += 1
	e.intencao = opcoes[sortear() % opcoes.size() if opcoes.size() > 1 else 0]
	contar("planejou", {"acao": e.intencao})

## Faz o que anunciou. Sem intenção (atordoado, por exemplo: e.intencao = ""), perde a vez.
func vez_do_monstro() -> void:
	var acao: String = e.intencao
	e.monstro.bloqueio = 0
	e.intencao = ""
	batidas = []
	contar("agiu", {"acao": acao})
	if acao != "":
		efeitos(dados.acoes[acao], "monstro", "heroi")
	if e.fim == "":
		fim_da_vez("monstro")
	if e.fim == "":
		planejar()

## Para desenhar em cima do inimigo: {"acao", "golpes": [7, 7], "perde": 9, "cai": false}. golpes é o número do ícone; perde, a vida que sai se o herói passar agora, já com o bloqueio dele.
## É a vez do inimigo de verdade, jogada em uma cópia: fraco, bloqueio e veneno mudam o número sozinhos. Chame de novo a cada fato. {} quando não há intenção.
func anuncio() -> Dictionary:
	if e.fim != "" or e.intencao == "":
		return {}
	var d = copia()
	d.e.heroi.vida += 9999 # senão, o golpe que mata esconderia os seguintes
	d.passar()
	var perde: int = mini(e.heroi.vida, e.heroi.vida + 9999 - d.e.heroi.vida)
	return {"acao": e.intencao, "golpes": d.batidas, "perde": perde, "cai": perde == e.heroi.vida}
# fim: intencao

## Para a carta na mão, antes de soltar: {"tira", "cai", "perde"}. tira é a vida que sai do inimigo; perde, o que ele tira do herói depois dela. {} se a carta não pode.
func prever(n: int) -> Dictionary:
	var d = copia()
	if d.jogar(n) != "":
		return {}
	return {"tira": e.monstro.vida - d.e.monstro.vida, "cai": d.e.fim == "heroi", "perde": d.anuncio().get("perde", 0)}

## O único lugar em que os estados mexem no golpe. Número que não muda nunca (força, armadura) entra aqui também.
func dano(n: int, de: Dictionary, em: Dictionary) -> int:
	var por := 100 # do dano, em porcentagem
	for nome: String in dados.estados:
		if de[nome] > 0:
			por = por * dados.estados[nome].get("forca", 100) / 100
		if em[nome] > 0:
			por = por * dados.estados[nome].get("sofre", 100) / 100
	@warning_ignore("integer_division") # o dano é inteiro, arredondado para baixo
	return n * por / 100

func efeitos(acao: Dictionary, quem: String, outro: String) -> void:
	for x: Dictionary in acao.faz:
		if e.fim != "":
			return
		var alvo: String = quem if acao.get("alvo", "") == "eu" or x.get("em", "") == "eu" else outro
		var u: Dictionary = e[alvo]
		match x.tipo:
			"golpe":
				ferir(alvo, dano(x.n, e[quem], u), quem)
			"comprar":
				comprar(x.n)
			"cura":
				u.vida = mini(u.max, u.vida + x.n)
				contar("curou", {"quem": alvo, "n": x.n})
			"soma":
				u[x.campo] = maxi(0, u[x.campo] + x.n)
				contar("somou", {"quem": alvo, "campo": x.campo, "n": x.n})
			_:
				push_error("efeito que não existe: %s" % x.tipo)

## de vazio é veneno e afins, que passam pelo bloqueio.
func ferir(alvo: String, n: int, de := "") -> void:
	var u: Dictionary = e[alvo]
	var seguro: int = mini(u.bloqueio, n) if de != "" else 0
	u.bloqueio -= seguro
	u.vida = maxi(0, u.vida - n + seguro)
	if de != "":
		batidas.append(n)
	if u.vida == 0:
		e.fim = "monstro" if alvo == "heroi" else "heroi" # quem venceu
	contar("dano", {"quem": alvo, "n": n - seguro, "seguro": seguro})

func abrir_turno() -> void:
	e.turno += 1
	e.heroi.bloqueio = 0
	e.heroi.energia = dados.heroi.energia
	contar("turno")
	comprar(dados.heroi.mao)

func fim_da_vez(quem: String) -> void: # o único lugar em que a duração cai
	var dores := []
	for nome: String in dados.estados:
		if e[quem][nome] > 0:
			e[quem][nome] -= 1
			if dados.estados[nome].has("dano"):
				dores.append(dados.estados[nome].dano)
	for n: int in dores:
		if e.fim == "":
			ferir(quem, n)

func comprar(quantas: int) -> void:
	for k in quantas:
		if e.mao.size() >= 10:
			return
		if e.compra.is_empty():
			e.compra = embaralhar(e.descarte)
			e.descarte = []
		if e.compra.is_empty():
			return
		e.mao.append(e.compra.pop_back())
		contar("comprou", {"carta": e.mao[-1]})

## O sorteio (mulberry32) é um número dentro do estado: fechar e abrir não muda a próxima carta.
func sortear() -> int:
	var s: int = (e.sorte + 0x6D2B79F5) & 0xFFFFFFFF
	e.sorte = s
	var t := ((s ^ (s >> 15)) * (1 | s)) & 0xFFFFFFFF
	t = ((t + (t ^ (t >> 7)) * (61 | t)) & 0xFFFFFFFF) ^ t
	return t ^ (t >> 14)

func embaralhar(lista: Array) -> Array: # e não Array.shuffle(), que usa a sorte global e não repete
	var c := lista.duplicate()
	for i in range(c.size() - 1, 0, -1):
		var k := sortear() % (i + 1)
		var guarda: int = c[i]
		c[i] = c[k]
		c[k] = guarda
	return c

func contar(tipo: String, mais := {}) -> void: # cada fato leva o estado daquele instante: a tela nunca lê o futuro
	if not mudo:
		fatos.append({"tipo": tipo, "e": e.duplicate(true)}.merged(mais))

## O JSON do Godot devolve 5.0 no lugar de 5, e 5.0 não serve de índice. Passe por aqui os dados e o save.
static func inteiros(x: Variant) -> Variant:
	if x is float:
		return int(x) if x == int(x) else x
	if x is Array:
		return x.map(inteiros)
	if x is Dictionary:
		var d := {}
		for k: Variant in x:
			d[k] = inteiros(x[k])
		return d
	return x
