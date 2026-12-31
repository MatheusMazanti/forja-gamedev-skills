class_name Mesa
extends RefCounted
## As regras e o estado (e) de um jogo de turnos, sem cena. O estado só tem Dictionary, Array, int e String, e só mudar() escreve nele.

var dados: Dictionary
var e: Dictionary
var inicio := {}
var grade: Grade # null em jogo sem mapa
var historico: Array[Dictionary] = []
var diario: Array[Array] = []
var fatos: Array[Dictionary] = []
var contados := 0
var revelou := false
var erro := "" # defeito nos dados ou no código: a jogada inteira volta
var explorar := {} # só dentro de ramos()
var aproximou := false # ramos() sorteou, em vez de contar
var recusas: Variant = null # só dentro de prever()

func _init(uns_dados: Dictionary, estado: Dictionary) -> void:
	dados = uns_dados
	e = estado
	grade = Grade.new(dados.mapa) if dados.has("mapa") else null

static func nova(uns_dados: Dictionary, semente: int):
	var m = new(uns_dados, {"versao": uns_dados.versao, "sorte": semente & 0xFFFFFFFF, "rodada": 0, "vez": [], "pilha": [], "espera": {}, "fim": "", "copias": [], "unidades": {}})
	for b in uns_dados.unidades:
		var t: Dictionary = uns_dados.tipos[b.tipo]
		var u := {"id": b.id, "tipo": b.tipo, "lado": b.lado, "em": b.get("em", -1), "vida": t.vida, "bloqueio": 0, "energia": 0, "passos": 0, "reacao": _reage(t), "agiu": 0, "demora": 0, "quando": 10000 / t.vel}
		for nome in uns_dados.estados:
			u[nome] = 0 # todo campo nasce aqui, com zero. Criar ou apagar campo depois mudaria a ordem deles
		var compra := []
		for acao in t.get("baralho", []): # cada cópia da carta é uma, e a mão guarda o número dela
			compra.append(m.e.copias.size())
			m.e.copias.append({"carta": m.e.copias.size(), "acao": acao, "custo": uns_dados.acoes[acao].custo})
		u.merge({"compra": m.embaralhar(compra), "mao": [], "descarte": [], "exilio": [], "jogo": []})
		if t.has("plano"):
			u.merge({"plano": 0, "intencao": "", "contra": ""})
		m.e.unidades[b.id] = u
	m.limpar()
	m.inicio = {"unidades": m.e.unidades, "copias": m.e.copias}.duplicate(true) # a tela parte daqui e toca m.fatos: a primeira mão chega carta por carta
	m.empilhar(m.e.unidades.keys().map(func(id): return {"tipo": "planejar", "quem": id}))
	m.resolver()
	return m

static func _reage(t: Dictionary) -> int: # quantas vezes por rodada
	return t.get("reage", 1) if t.has("reacoes") else 0

## O que veio de JSON volta com 5.0 no lugar de 5, e casa 12.0 não serve de índice. Passe por aqui os dados e o save.
static func inteiros(x: Variant) -> Variant:
	match typeof(x):
		TYPE_FLOAT: return int(x)
		TYPE_ARRAY: return x.map(inteiros)
		TYPE_DICTIONARY:
			var d := {}
			for k in x:
				d[k] = inteiros(x[k])
			return d
	return x

func copia():
	return get_script().new(dados, e.duplicate(true))

func limpar() -> void:
	diario = []
	fatos = []
	contados = 0
	revelou = false
	erro = ""

# trecho: miolo
## O único lugar que escreve no estado. Guarda o valor antigo: desfazer é ler o diário de trás para frente. Lista não leva append(): troque por outra.
func mudar(alvo: Dictionary, campo: String, valor: Variant) -> void:
	if not alvo.has(campo):
		erro = "campo que não existe: %s" % campo
		return
	diario.append([alvo, campo, alvo[campo]])
	alvo[campo] = valor

static func voltar(um_diario: Array) -> void:
	for i in range(um_diario.size() - 1, -1, -1):
		um_diario[i][0][um_diario[i][1]] = um_diario[i][2]

## O que a tela vai mostrar. "muda" leva todo campo de boneco que mudou desde o fato anterior, e "cartas", o das cópias de carta: nada muda sem a tela saber.
func fato(nome: String, extra := {}) -> void:
	if explorar:
		return
	var muda := {}
	var cartas := {}
	for k in range(contados, diario.size()):
		var alvo: Dictionary = diario[k][0]
		if alvo.has("lado"):
			muda.get_or_add(alvo.id, {})[diario[k][1]] = alvo[diario[k][1]]
		elif alvo.has("carta"):
			cartas.get_or_add(alvo.carta, {})[diario[k][1]] = alvo[diario[k][1]]
	contados = diario.size()
	fatos.append({"tipo": nome, "muda": muda, "cartas": cartas}.merged(extra))

## Confere, aplica e devolve os fatos. Um erro no meio devolve o estado de antes.
func fazer(cmd: Dictionary) -> Dictionary:
	var motivo := validar(cmd)
	if motivo != "":
		return {"ok": false, "motivo": motivo, "fatos": []}
	limpar()
	call("cmd_" + cmd.tipo, cmd)
	resolver()
	if erro != "": # em GDScript não há exceção: quem achou o defeito anotou, e a jogada volta aqui
		voltar(diario)
		return {"ok": false, "motivo": "erro: " + erro, "fatos": []}
	if diario.slice(contados).any(func(x): return not x[0].has("sorte")): # tudo menos o próprio estado
		fato("ajuste") # efeito novo que mudou um boneco ou uma carta e esqueceu de avisar
	historico.append({"cmd": cmd, "diario": diario, "revelou": revelou})
	return {"ok": true, "motivo": "", "fatos": fatos}

func desfazer() -> Dictionary:
	if historico.is_empty():
		return {}
	var h: Dictionary = historico.pop_back()
	voltar(h.diario)
	return h.cmd

## Para o jogador: só volta o que não sorteou, não comprou carta, não causou reação e não passou a vez. Senão, desfazer vira espiar.
func pode_desfazer() -> bool:
	return not historico.is_empty() and not historico[-1].revelou

## A pilha resolve de cima para baixo, e cada efeito pode pôr outros em cima. Ela mora no estado: dá para salvar no meio de uma pergunta.
func empilhar(efeitos: Array) -> void:
	efeitos.reverse() # o primeiro da lista fica em cima
	mudar(e, "pilha", e.pilha + efeitos)

func resolver() -> void:
	var n := 0
	while e.fim == "" and e.espera.is_empty() and erro == "":
		if e.pilha.is_empty():
			if e.vez:
				return
			empilhar([{"tipo": "proximaVez"}]) # ninguém da vez pode mais agir: passou, ou morreu no contra-ataque
		n += 1
		var x: Dictionary = e.pilha[-1]
		mudar(e, "pilha", e.pilha.slice(0, -1))
		if n > 500:
			erro = "laço de efeitos: %s" % x.tipo
		elif not has_method("ef_" + x.tipo):
			erro = "efeito que não existe: %s" % x.tipo
		elif not x.has("de") or vivo(x.de): # quem cai no meio da própria ação não termina o resto dela
			call("ef_" + x.tipo, x)
# fim: miolo

## Inteiro de 0 a 2^32-1 (mulberry32). O gerador é um número só, dentro do estado: salvar, desfazer e repetir valem para ele também.
func sortear() -> int:
	var s: int = (e.sorte + 0x6D2B79F5) & 0xFFFFFFFF
	mudar(e, "sorte", s)
	revelou = true
	var t := ((s ^ (s >> 15)) * (1 | s)) & 0xFFFFFFFF
	t = ((t + (t ^ (t >> 7)) * (61 | t)) & 0xFFFFFFFF) ^ t
	return t ^ (t >> 14)

## Um índice, com estes pesos: escolha([70, 30]) dá 0 em 70% das vezes. Todo acaso das regras passa por aqui, e por isso a prévia conhece todos os resultados.
func escolha(pesos: Array) -> int:
	var bons := range(pesos.size()).filter(func(k): return pesos[k] > 0)
	if bons.size() == 1: # o que é certo não gasta sorte
		return bons[0]
	var total: int = pesos.reduce(func(a, b): return a + b)
	if explorar and explorar.dado:
		explorar.dado = explorar.dado * 16807 % 2147483647
	elif explorar:
		if explorar.i == explorar.roteiro.size():
			for k in bons.slice(1):
				explorar.fila.append(explorar.roteiro + [k])
			explorar.roteiro.append(bons[0])
		var k: int = explorar.roteiro[explorar.i]
		explorar.i += 1
		explorar.peso *= pesos[k] / float(total)
		return k
	var x: int = (explorar.dado if explorar else sortear()) % total
	for k in bons:
		x -= pesos[k]
		if x < 0:
			return k
	return bons[-1]

func embaralhar(lista: Array) -> Array: # e não Array.shuffle(), que usa a sorte global e não repete
	var c := lista.duplicate()
	for i in range(c.size() - 1, 0, -1):
		var k := sortear() % (i + 1)
		var guarda = c[i]
		c[i] = c[k]
		c[k] = guarda
	return c

func vivo(id: String) -> Dictionary: # {} quando caiu, ou não existe
	var u: Dictionary = e.unidades.get(id, {})
	return u if u and u.vida > 0 else {}

func vivos() -> Array:
	return e.unidades.values().filter(func(u): return u.vida > 0)

func inimigos(u: Dictionary) -> Array:
	return vivos().filter(func(x): return x.lado != u.lado)

func tipo(u: Dictionary) -> Dictionary:
	return dados.tipos[u.tipo]

func lado_da_vez() -> String:
	var id: String = e.espera.quem if e.espera else e.vez[0] if e.vez else ""
	return e.unidades[id].lado if id else ""

## Onde u pode parar. Aliado deixa passar, inimigo barra, e ninguém para em cima de ninguém.
func destinos(u: Dictionary, passos: int = u.passos) -> Dictionary:
	if grade == null or passos < 1:
		return {"casas": [], "veio": {}}
	var barra := {}
	var cheias := {u.em: true}
	for x in vivos():
		cheias[x.em] = true
		if x.lado != u.lado:
			barra[x.em] = true
	var r := grade.alcance(u.em, passos, barra)
	return {"casas": r.custo.keys().filter(func(c): return not cheias.has(c)), "veio": r.veio}

## Onde u consegue acertar alguém neste turno, andando antes: a área vermelha que a tela mostra ao tocar no inimigo.
func ameaca(u: Dictionary) -> Array:
	var de: Array = [u.em] + destinos(u, tipo(u).get("passos", 0)).casas
	var acoes: Array = tipo(u).acoes.map(func(a): return dados.acoes[a]).filter(func(a): return a.has("alcance") and a.get("alvo", "inimigo") == "inimigo")
	return range(grade.custo.size()).filter(func(c): return grade.custo[c] > 0 and acoes.any(func(a):
		return de.any(func(d): return grade.distancia(d, c) <= a.alcance and (not a.get("visao", false) or grade.ve(d, c)))))

## O que o comando usa: uma ação do tipo dele, ou uma carta da mão. Os dois são a mesma coisa daqui em diante.
func uso(u: Dictionary, c: Dictionary) -> Dictionary:
	if c.has("carta"):
		return {"def": dados.acoes[e.copias[c.carta].acao], "custo": e.copias[c.carta].custo} if u.mao.has(c.carta) else {}
	return {"def": dados.acoes[c.acao], "custo": dados.acoes[c.acao].custo} if tipo(u).acoes.has(c.get("acao")) else {}

## Por que não vale mirar aí: "" quando vale. Com alvo "carta", outra é uma carta da mão que não é a jogada.
func mira(u: Dictionary, def: Dictionary, c: Dictionary) -> String:
	var quer: String = def.get("alvo", "inimigo")
	var alvo: Variant = c.get("alvo")
	if quer in ["eu", "todos", "carta"]:
		var serve: bool = quer != "carta" or (u.mao.has(c.get("outra")) and c.outra != c.get("carta"))
		return "" if serve and alvo is String and alvo == "" else "alvo"
	var t := vivo(alvo) if alvo is String else {}
	if not t or (t.lado == u.lado) != (quer == "aliado"):
		return "alvo"
	if grade != null and grade.distancia(u.em, t.em) > def.alcance:
		return "longe"
	return "visao" if grade != null and def.get("visao", false) and not grade.ve(u.em, t.em) else ""

## "" ou o motivo da recusa, para a tela explicar. O comando pode vir da rede: nada aqui confia nele.
func validar(c: Dictionary) -> String:
	var que: Variant = c.get("tipo")
	if e.fim != "":
		return "fim"
	if e.espera:
		return "" if que == "responder" and c.get("quem") == e.espera.quem and ([""] + e.espera.opcoes).has(c.get("reacao")) else "espera"
	if not e.vez.has(c.get("quem")):
		return "vez"
	var u: Dictionary = e.unidades[c.quem]
	if que == "passar":
		return ""
	if que == "mover":
		return "" if destinos(u).casas.has(c.get("para")) else "longe"
	var x := uso(u, c) if que == "agir" else {}
	if not x:
		return "comando"
	return "energia" if x.custo > u.energia else mira(u, x.def, c)

## Tudo o que dá para fazer agora. A tela acende, a máquina escolhe e o teste sorteia a partir daqui.
func comandos() -> Array[Dictionary]:
	var saida: Array[Dictionary] = []
	if e.fim != "":
		return saida
	if e.espera:
		for reacao in [""] + e.espera.opcoes:
			saida.append({"tipo": "responder", "quem": e.espera.quem, "reacao": reacao})
		return saida
	for quem in e.vez:
		var u: Dictionary = e.unidades[quem]
		saida.append({"tipo": "passar", "quem": quem})
		for x in tipo(u).acoes.map(func(a): return {"acao": a}) + u.mao.map(func(a): return {"carta": a}):
			var alvos: Array = u.mao.map(func(c): return {"alvo": "", "outra": c}) if uso(u, x).def.get("alvo", "") == "carta" else ([""] + e.unidades.keys()).map(func(a): return {"alvo": a})
			for y in alvos:
				var c := {"tipo": "agir", "quem": quem}.merged(x).merged(y)
				if validar(c) == "":
					saida.append(c)
		for para in destinos(u).casas:
			saida.append({"tipo": "mover", "quem": quem, "para": para})
	return saida

# trecho: acerto
## O único lugar em que atacante, alvo e casa mexem no golpe. Defesa, altura e vantagem de arma entram aqui: a prévia e a máquina já contam com elas.
func acerto(a: Dictionary, t: Dictionary, x: Dictionary) -> Dictionary:
	var por := 100 # do dano, em porcentagem
	for nome in dados.estados:
		if a[nome] > 0:
			por = por * dados.estados[nome].get("forca", 100) / 100
		if t[nome] > 0:
			por = por * dados.estados[nome].get("sofre", 100) / 100
	return {"chance": maxi(0, x.chance - (grade.cobertura[t.em] if grade else 0)), "por": por}
# fim: acerto

## Todos os resultados possíveis de um comando, cada um com o peso dele. Joga de verdade e desfaz: a prévia e o golpe são a mesma conta.
## Com resultados demais, sorteia quatro vezes o limite, com um gerador só dela, e liga aproximou: parar no meio daria uma chance errada.
func ramos(cmd: Dictionary, ler: Callable, limite := 256) -> Array[Dictionary]:
	var saida: Array[Dictionary] = []
	var fila: Array[Array] = [[]]
	var dado := 0 # 0 enquanto conta; depois, o gerador do sorteio
	aproximou = false
	while fila:
		if dado == 0 and saida.size() == limite:
			aproximou = true
			dado = 1
			saida.clear()
			fila.assign(range(4 * limite).map(func(_k): return []))
		var este := {"roteiro": fila.pop_back(), "i": 0, "peso": 1.0, "fila": fila, "dado": dado}
		explorar = este
		var r := fazer(cmd)
		dado = este.dado
		if r.ok:
			saida.append({"peso": 0.25 / limite if dado else este.peso, "valor": ler.call()})
			desfazer()
	explorar = {}
	return saida

## Para a tela, antes de confirmar: { "b1": { "chance": 0.7, "min": 2, "max": 4, "cai": 0.2, "pergunta": ["aparar"], "aproximado": false } }. Perda negativa é cura.
## Os números são os de quem recusa toda pergunta; pergunta diz com o que ele ainda pode responder.
func prever(cmd: Dictionary) -> Dictionary:
	var r := {}
	if validar(cmd) != "":
		return r
	var vidas := func() -> Array: return e.unidades.values().map(func(u): return u.vida)
	var antes: Array = vidas.call()
	var ids: Array = e.unidades.keys()
	recusas = []
	var todos := ramos(cmd, vidas)
	var perguntas: Array = recusas
	recusas = null
	var linha := func(id: String) -> Dictionary: return r.get_or_add(id, {"chance": 0.0, "min": 0, "max": 0, "cai": 0.0, "pergunta": [], "aproximado": aproximou})
	for ramo in todos:
		for k in ids.size():
			var perde: int = antes[k] - ramo.valor[k]
			if perde == 0:
				continue
			var x: Dictionary = linha.call(ids[k])
			x.min = mini(x.min, perde) if x.chance else perde
			x.max = maxi(x.max, perde) if x.chance else perde
			x.chance += ramo.peso
			x.cai += ramo.peso if ramo.valor[k] == 0 else 0.0
	for p in perguntas:
		var x: Dictionary = linha.call(p.quem)
		x.pergunta += p.opcoes.filter(func(o): return not x.pergunta.has(o))
	return r

## Quem age agora, e se a rodada virou. Os três modos usam a mesma função, e a barra de ordem também.
func proximos(quais: Array) -> Dictionary:
	var vel := func(u: Dictionary) -> int: return dados.tipos[u.tipo].vel
	var rapido := func(a, b) -> bool: return vel.call(a) > vel.call(b) or (vel.call(a) == vel.call(b) and a.id < b.id) # sort_custom não é estável: sem desempate, a ordem muda sozinha
	if dados.iniciativa == "linha":
		quais.sort_custom(func(a, b): return a.quando < b.quando or (a.quando == b.quando and rapido.call(a, b)))
		return {"quem": quais.slice(0, 1), "virou": true} # aqui a rodada conta as vezes
	var faltam := quais.filter(func(u): return u.agiu == 0)
	var virou := faltam.is_empty()
	if virou:
		faltam = quais
	if dados.iniciativa == "velocidade":
		faltam.sort_custom(rapido)
		return {"quem": faltam.slice(0, 1), "virou": virou}
	for lado in dados.lados: # "lados": o lado inteiro age, na ordem que quiser
		var dele := faltam.filter(func(u): return u.lado == lado)
		if dele:
			return {"quem": dele, "virou": virou}
	return {"quem": [], "virou": virou}

## A espera na linha do tempo: ação rápida (tempo 50) volta antes. Inteiro, para não acumular erro.
func espera(u: Dictionary, demora: int) -> int:
	return (demora if demora > 0 else 50) * 100 / tipo(u).vel

## As próximas n vezes, para a barra de ordem, supondo ação comum de todos.
func ordem(n: int) -> Array:
	var copias := vivos().map(func(u): return u.duplicate())
	var quem := copias.filter(func(u): return e.vez.has(u.id))
	var saida := []
	while saida.size() < n:
		for u in quem:
			saida.append(u.id)
			u.agiu = 1
			u.quando += espera(u, 100)
		var x := proximos(copias.duplicate())
		if x.virou:
			for u in copias:
				u.agiu = 0
		quem = x.quem
	return saida.slice(0, n)

func cmd_mover(c: Dictionary) -> void:
	var u: Dictionary = e.unidades[c.quem]
	empilhar([{"tipo": "passo", "quem": c.quem, "sai": u.em, "casas": Grade.caminho(destinos(u).veio, c.para)}])

func cmd_agir(c: Dictionary) -> void:
	var u: Dictionary = e.unidades[c.quem]
	var x := uso(u, c)
	mudar(u, "energia", u.energia - x.custo)
	mudar(u, "demora", u.demora + x.def.get("tempo", 100))
	if u.get("intencao", "") != "": # cumpriu o que anunciou: a próxima sai no fim da vez dele
		mudar(u, "intencao", "")
	if c.has("carta"): # sai da mão já: "compre 2" com a mão cheia conta esta vaga
		mudar(u, "mao", u.mao.filter(func(k): return k != c.carta))
		mudar(u, "jogo", u.jogo + [c.carta])
	fato("agiu", {"quem": c.quem, "acao": e.copias[c.carta].acao if c.has("carta") else c.acao, "alvo": c.alvo})
	if x.def.get("encerra", false):
		empilhar([{"tipo": "fimDaVez", "quem": c.quem}])
	if c.has("carta"): # embaixo dos efeitos: no descarte antes da hora, "compre 1" devolveria a própria carta
		empilhar([{"tipo": "guardar", "quem": c.quem, "carta": c.carta, "onde": "exilio" if x.def.get("exila", false) else "descarte"}])
	lancar(x.def, c.quem, c.alvo, {"reagindo": false, "outra": c.get("outra")})

func cmd_passar(c: Dictionary) -> void:
	empilhar([{"tipo": "fimDaVez", "quem": c.quem}])

func cmd_responder(c: Dictionary) -> void:
	var contra: String = e.espera.contra
	mudar(e, "espera", {})
	revelou = true # senão, quem atacou desfaz a decisão do outro
	if c.reacao != "":
		empilhar([{"tipo": "reagir", "quem": c.quem, "contra": contra, "reacao": c.reacao}])

## Põe na pilha os efeitos de uma ação, carta ou reação: um efeito de cada vez, em todos os alvos. Com em "eu", ele cai em quem usou, uma vez só.
func lancar(def: Dictionary, de: String, alvo: String, resto: Dictionary) -> void:
	var u: Dictionary = e.unidades[de]
	var alvos := [alvo]
	match def.get("alvo", "inimigo"):
		"eu", "carta": alvos = [de]
		"todos": alvos = inimigos(u).filter(func(x): return grade == null or not def.has("alcance") or grade.distancia(u.em, x.em) <= def.alcance).map(func(x): return x.id)
	var lista := []
	for x in def.faz:
		for em in [de] if x.get("em", "") == "eu" else alvos:
			lista.append(x.merged({"de": de, "em": em}, true).merged(resto))
	empilhar(lista)

# Uma função por tipo de efeito, chamada pelo nome que está nos dados. Carta, golpe, veneno e reação nova entram nos dados, e não aqui.
func ef_proximaVez(_x: Dictionary) -> void:
	var r := proximos(vivos())
	if r.virou or e.rodada == 0:
		mudar(e, "rodada", e.rodada + 1)
	if r.virou:
		for u in vivos():
			mudar(u, "agiu", 0)
	mudar(e, "vez", r.quem.map(func(u): return u.id))
	revelou = true
	fato("vez", {"quem": e.vez, "rodada": e.rodada})
	empilhar(e.vez.map(func(id): return {"tipo": "comecoDaVez", "quem": id}))

func ef_comecoDaVez(x: Dictionary) -> void:
	var u: Dictionary = e.unidades[x.quem]
	var t := tipo(u)
	var novos := {"energia": t.energia, "passos": t.get("passos", 0), "reacao": _reage(t), "bloqueio": 0, "demora": 0}
	for campo in novos:
		mudar(u, campo, novos[campo])
	fato("comecou", {"quem": x.quem})
	if t.has("mao"):
		empilhar([{"tipo": "comprar", "em": x.quem, "n": t.mao}])

func ef_guardar(x: Dictionary) -> void:
	var u: Dictionary = e.unidades[x.quem]
	mudar(u, "jogo", u.jogo.filter(func(k): return k != x.carta))
	mudar(u, x.onde, u[x.onde] + [x.carta])
	fato("guardou", {"quem": x.quem, "carta": x.carta})

func ef_fimDaVez(x: Dictionary) -> void:
	var u := vivo(x.quem)
	if not u: # a ação encerrava a vez, e ele caiu no contra-ataque
		return
	var dores := []
	mudar(u, "descarte", u.descarte + u.mao)
	mudar(u, "mao", [])
	for nome in dados.estados: # o único lugar em que a duração cai
		if u[nome] > 0:
			if dados.estados[nome].has("dano"):
				dores.append({"tipo": "dano", "em": x.quem, "n": dados.estados[nome].dano, "direto": true})
			mudar(u, nome, u[nome] - 1)
	mudar(u, "agiu", 1)
	mudar(u, "quando", u.quando + espera(u, u.demora))
	mudar(e, "vez", e.vez.filter(func(id): return id != x.quem))
	fato("terminou", {"quem": x.quem})
	empilhar(dores + [{"tipo": "planejar", "quem": x.quem}])

## Anda até a próxima casa livre e abre a janela de quem vigia. Por cima de aliado passa direto: assim, quem é parado no caminho sempre tem casa para ficar.
func ef_passo(x: Dictionary) -> void:
	var u := vivo(x.quem)
	var trecho := []
	var gasto := 0
	for casa in x.casas:
		var dono: Array = vivos().filter(func(y): return y.em == casa)
		trecho.append(casa)
		gasto += grade.custo[casa]
		if dono.is_empty():
			break
		if not u or dono[0].lado != u.lado or casa == x.casas[-1]: # fecharam o caminho
			return
	if not u or u.em != x.sai or gasto > u.passos: # caiu, foi empurrado, ou perdeu os passos: larga o resto
		return
	for casa in trecho:
		mudar(u, "passos", u.passos - grade.custo[casa])
		mudar(u, "em", casa)
		fato("andou", {"quem": x.quem, "casa": casa})
	var depois: Array = inimigos(u).map(func(i): return {"tipo": "janela", "quando": "passo", "quem": i.id, "contra": x.quem})
	if trecho.size() < x.casas.size():
		depois.append({"tipo": "passo", "quem": x.quem, "sai": u.em, "casas": x.casas.slice(trecho.size())})
	empilhar(depois)

func ef_golpe(x: Dictionary) -> void:
	var t := vivo(x.em)
	if not t:
		return
	if not x.has("avisado"): # volta para a pilha, embaixo da reação
		empilhar([{"tipo": "janela", "quando": "antes", "quem": x.em, "contra": x.de}, x.merged({"avisado": true})])
		return
	var depois := [] if x.reagindo else [{"tipo": "janela", "quando": "depois", "quem": x.em, "contra": x.de}] # ninguém revida um revide
	var conta := acerto(vivo(x.de), t, x)
	if escolha([conta.chance, 100 - conta.chance]) == 1:
		fato("errou", {"quem": x.de, "alvo": x.em})
		empilhar(depois)
		return
	var iguais := range(x.dano[0], x.dano[1] + 1).map(func(_k): return 1)
	var n: int = (x.dano[0] + escolha(iguais)) * conta.por / 100
	var mais: Array = x.get("mais", []).map(func(y): return y.merged({"de": x.de, "em": x.de if y.get("em", "") == "eu" else x.em}, true))
	empilhar([{"tipo": "dano", "em": x.em, "n": n}] + mais + depois)

## O momento de reagir: antes do golpe, depois dele, ou a cada passo na área vigiada.
func ef_janela(x: Dictionary) -> void:
	var u := vivo(x.quem)
	if not u or u.reacao < 1 or not vivo(x.contra):
		return
	var todas: Dictionary = tipo(u).get("reacoes", {})
	var opcoes := todas.keys().filter(func(nome): return todas[nome].quando == x.quando and (todas[nome].get("alvo", "") == "eu" or mira(u, todas[nome], {"alvo": x.contra}) == ""))
	if opcoes.is_empty():
		return
	if not opcoes.any(func(nome): return todas[nome].get("pergunta", false)):
		empilhar([{"tipo": "reagir", "quem": x.quem, "contra": x.contra, "reacao": opcoes[0]}])
		return
	if recusas != null: # na prévia da tela, segue como se ele recusasse
		recusas.append({"quem": x.quem, "opcoes": opcoes})
		return
	mudar(e, "espera", {"quem": x.quem, "contra": x.contra, "opcoes": opcoes}) # a partida para aqui, com a pilha guardada, até vir o comando "responder"
	revelou = true
	fato("pergunta", e.espera)

func ef_reagir(x: Dictionary) -> void:
	var u: Dictionary = e.unidades[x.quem]
	mudar(u, "reacao", u.reacao - 1)
	revelou = true
	fato("reagiu", {"quem": x.quem, "contra": x.contra, "reacao": x.reacao})
	lancar(tipo(u).reacoes[x.reacao], x.quem, x.contra, {"reagindo": true})

func ef_anular(x: Dictionary) -> void: # tira o golpe que a reação interrompeu. Ele pode estar embaixo de outros efeitos dela
	for i in range(e.pilha.size() - 1, -1, -1):
		if e.pilha[i].has("avisado") and e.pilha[i].em == x.de:
			mudar(e, "pilha", e.pilha.slice(0, i) + e.pilha.slice(i + 1))
			return

func ef_parar(x: Dictionary) -> void: # quem anda fica onde está
	mudar(e, "pilha", e.pilha.filter(func(y): return y.tipo != "passo" or y.quem != x.em))
	fato("parou", {"quem": x.em})

func ef_dano(x: Dictionary) -> void:
	var t := vivo(x.em)
	if not t:
		return
	var seguro: int = 0 if x.get("direto", false) else mini(t.bloqueio, x.n)
	mudar(t, "bloqueio", t.bloqueio - seguro)
	mudar(t, "vida", maxi(0, t.vida - x.n + seguro))
	fato("dano", {"quem": x.em, "n": x.n - seguro, "seguro": seguro})
	if t.vida > 0:
		return
	mudar(e, "vez", e.vez.filter(func(id): return id != x.em)) # sem isto, o jogo espera para sempre a jogada de quem morreu no contra-ataque
	fato("caiu", {"quem": x.em})
	var restam := vivos()
	if restam.any(func(u): return u.lado != restam[0].lado):
		for u in restam: # quem mirava nele escolhe outro alvo, e a jogada anunciada continua a mesma
			if u.get("intencao", "") != "" and u.contra == x.em:
				mudar(u, "contra", mirar(u))
				fato("planejou", {"quem": u.id, "acao": u.intencao, "alvo": u.contra})
		return
	mudar(e, "pilha", [])
	mudar(e, "fim", restam[0].lado)
	fato("fim", {"lado": e.fim})

func ef_cura(x: Dictionary) -> void:
	var t := vivo(x.em)
	if t:
		mudar(t, "vida", mini(tipo(t).vida, t.vida + x.n))
		fato("curou", {"quem": x.em, "n": x.n})

func ef_soma(x: Dictionary) -> void: # bloqueio, energia, veneno, fraco. Sem o piso, antídoto a mais vira imunidade
	var t := vivo(x.em)
	if t:
		mudar(t, x.campo, maxi(0, t.get(x.campo, 0) + x.n))
		fato("somou", {"quem": x.em, "campo": x.campo, "n": x.n})

func ef_comprar(x: Dictionary) -> void:
	var u := vivo(x.em)
	for k in x.n if u else 0:
		if u.mao.size() >= 10 or (u.compra.is_empty() and u.descarte.is_empty()): # antes de embaralhar: a mão cheia não gasta sorte
			return
		if u.compra.is_empty():
			mudar(u, "compra", embaralhar(u.descarte))
			mudar(u, "descarte", [])
		var carta: int = u.compra[-1]
		mudar(u, "compra", u.compra.slice(0, -1))
		mudar(u, "mao", u.mao + [carta])
		revelou = true
		fato("comprou", {"quem": x.em, "carta": carta})

# trecho: intencao
## O inimigo que tem "plano" escolhe a próxima jogada no fim da vez dele e guarda a ação e o alvo. O número nunca é guardado: ele sai de anuncio(), com o jogo de agora.
func ef_planejar(x: Dictionary) -> void:
	var u := vivo(x.quem)
	if not u or not tipo(u).has("plano"):
		return
	var plano: Array = tipo(u).plano # roda em ordem; uma lista dentro dele é sorteio
	var jogada: Variant = plano[u.plano % plano.size()]
	var opcoes: Array = jogada if jogada is Array else [jogada]
	mudar(u, "plano", u.plano + 1)
	mudar(u, "intencao", opcoes[escolha(opcoes.map(func(_o): return 1))])
	mudar(u, "contra", mirar(u))
	fato("planejou", {"quem": x.quem, "acao": u.intencao, "alvo": u.contra})

## Contra quem vai a jogada anunciada: um inimigo ao acaso, ou o aliado que perdeu mais vida. Se o alvo cai antes da hora, ef_dano() chama de novo.
func mirar(u: Dictionary) -> String:
	var quer: String = dados.acoes[u.intencao].get("alvo", "inimigo")
	if quer == "aliado":
		var falta := func(y: Dictionary) -> int: return tipo(y).vida - y.vida
		return vivos().filter(func(y): return y.lado == u.lado).reduce(func(a, b): return b if falta.call(b) > falta.call(a) else a).id
	var lista := inimigos(u) if quer == "inimigo" else []
	return lista[escolha(lista.map(func(_y): return 1))].id if lista else ""

## O comando de quem anunciou e está na vez; {} se ninguém anunciou. Atordoado (mudar(u, "intencao", "")) ou sem poder agir, passa a vez.
func anunciado(quem: String = e.vez[0] if e.vez else "") -> Dictionary:
	if e.fim != "" or e.espera or quem == "" or not tipo(e.unidades[quem]).has("plano"):
		return {}
	var cmd := {"tipo": "agir", "quem": quem, "acao": e.unidades[quem].intencao, "alvo": e.unidades[quem].contra}
	return cmd if validar(cmd) == "" else {"tipo": "passar", "quem": quem}

## Para desenhar em cima do inimigo: {"acao", "alvo", "bruto", "previsto"}, os dois no formato de prever(). bruto.h1.max é o número do ícone; previsto.h1, a vida que sai mesmo, com o bloqueio de agora.
## É a vez dele de verdade, jogada em uma cópia: fraco, bloqueio e veneno mudam o número sozinhos. Chame de novo a cada fato.
func anuncio(quem: String) -> Dictionary:
	var u := vivo(quem)
	if e.fim != "" or u.get("intencao", "") == "":
		return {}
	var m = copia()
	for k in 99: # até a vez dele, com todos passando
		if m.e.fim != "" or (not m.e.espera and m.e.vez.has(quem)):
			break
		m.fazer({"tipo": "responder", "quem": m.e.espera.quem, "reacao": ""} if m.e.espera else {"tipo": "passar", "quem": m.e.vez[0]})
	var cmd := {"tipo": "agir", "quem": quem, "acao": u.intencao, "alvo": u.contra}
	var previsto: Dictionary = m.prever(cmd)
	for y in m.inimigos(u): # a vida que sobra é para o golpe que mata não esconder os seguintes
		y.bloqueio = 0
		y.vida += 9999
	return {"acao": u.intencao, "alvo": u.contra, "bruto": m.prever(cmd), "previsto": previsto}
# fim: intencao

# trecho: empurrar
## Empurra o alvo n casas para longe de quem bateu. Parede, beirada do mapa ou outro boneco no caminho: para ali e leva 2 de dano.
func ef_empurrar(x: Dictionary) -> void:
	var alvo := vivo(x.em)
	if not alvo: # o golpe que veio antes já derrubou
		return
	var rumo := grade.rumo(e.unidades[x.de].em, alvo.em)
	var em := grade.eixo(alvo.em)
	for i in range(1, x.n + 1):
		var p := em + rumo * i
		var casa := grade.casa(p.x, p.y)
		if not grade.livre(p.x, p.y) or vivos().any(func(u): return u.em == casa):
			empilhar([{"tipo": "dano", "em": x.em, "n": 2}]) # o dano é outro efeito: a morte, a vez e o fim já estão lá
			return
		mudar(alvo, "em", casa)
		fato("empurrado", {"quem": x.em, "casa": casa})
# fim: empurrar

# trecho: baratear
## Muda outra carta da mão, a que o comando trouxe em "outra". Cada cópia é um registro em e.copias: as outras iguais não mudam. Para melhorar, troque acao em vez de custo.
func ef_baratear(x: Dictionary) -> void:
	@warning_ignore("shadowed_variable") # copia() é a da mesa inteira
	var copia: Dictionary = e.copias[x.outra]
	mudar(copia, "custo", maxi(0, copia.custo - x.n))
	fato("barateou", {"quem": x.de, "carta": x.outra})
# fim: baratear

## Um número que resume o estado. Igual nas três engines, para achar em que comando duas partidas se separaram.
func resumo() -> int:
	var texto := func(x: Variant) -> String: return ",".join(x.map(func(y): return str(y))) if x is Array else str(x)
	var partes := [str(e.sorte), str(e.rodada), texto.call(e.vez), str(e.pilha.size()), e.espera.get("quem", ""), e.fim]
	for c in e.copias:
		partes.append(c.acao + str(c.custo))
	for u in e.unidades.values():
		for campo in u:
			partes.append(texto.call(u[campo]))
	var h := 2166136261
	for letra in "|".join(partes).to_utf8_buffer():
		h = ((h ^ letra) * 16777619) & 0xFFFFFFFF
	return h

## registro: { "semente", "comandos", "contas" }, com um resumo() por comando. Devolve o índice do primeiro que deu outro resultado, ou -1.
static func repetir(uns_dados: Dictionary, registro: Dictionary) -> int:
	var m = nova(uns_dados, registro.semente)
	for i in registro.comandos.size():
		if not m.fazer(registro.comandos[i]).ok or m.resumo() != registro.contas[i]:
			return i
	return -1

## O tabuleiro. Casa é um número: linha × largura + coluna. No hex, as linhas ímpares ficam meia casa para a direita, como no TileMapLayer.
class Grade extends RefCounted:
	const FORMAS := {
		"quadrada": [[1, 0], [0, 1], [-1, 0], [0, -1]],
		"diagonal": [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]],
		"hex": [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]], # em coordenada axial
	}
	var forma: String
	var largura: int
	var altura: int
	var custo: Array # um inteiro por casa, o preço de ENTRAR nela. 0 é parede: não passa e não deixa ver
	var cobertura: Array # quantos pontos de chance perde o golpe contra quem está em cada casa
	var vizinhos: Array[Array] = []

	func _init(mapa: Dictionary) -> void:
		forma = mapa.get("forma", "quadrada")
		largura = mapa.largura
		custo = mapa.custo
		cobertura = mapa.get("cobertura", custo.map(func(_c): return 0))
		@warning_ignore("integer_division")
		altura = custo.size() / largura
		for c in custo.size():
			var p := eixo(c)
			var lista := []
			for d in FORMAS[forma]:
				if forma == "diagonal" and d[0] != 0 and d[1] != 0 and not (livre(p.x + d[0], p.y) and livre(p.x, p.y + d[1])):
					continue # na diagonal, não corta quina de parede
				var v := casa(p.x + d[0], p.y + d[1])
				if v >= 0 and custo[v] > 0:
					lista.append(v)
			vizinhos.append(lista)

	func eixo(c: int) -> Vector2i:
		@warning_ignore("integer_division")
		var y := c / largura
		var x := c % largura
		return Vector2i(x - (y >> 1) if forma == "hex" else x, y)

	func casa(q: int, r: int) -> int:
		var x := q + (r >> 1) if forma == "hex" else q
		return -1 if x < 0 or x >= largura or r < 0 or r >= altura else r * largura + x # sem isto, sair pela direita entra na linha de baixo

	func livre(q: int, r: int) -> bool:
		var c := casa(q, r)
		return c >= 0 and custo[c] > 0 # vetor[-1] é o último, e não um erro

	func distancia(a: int, b: int) -> int:
		var d := eixo(b) - eixo(a)
		match forma:
			"quadrada": return absi(d.x) + absi(d.y)
			"diagonal": return maxi(absi(d.x), absi(d.y))
		return (absi(d.x) + absi(d.y) + absi(d.x + d.y)) >> 1 # a soma é sempre par

	## De casa em casa, a direção que mais se afasta de a, para quem está em b.
	func rumo(a: int, b: int) -> Vector2i:
		var d := eixo(b) - eixo(a)
		var melhor := Vector2i.ZERO
		var maior := -1
		for f in FORMAS[forma]:
			var quanto: int = f[0] * d.x + f[1] * d.y + ((f[0] + f[1]) * (d.x + d.y) if forma == "hex" else 0)
			if quanto > maior:
				maior = quanto
				melhor = Vector2i(f[0], f[1])
		return melhor

	## Até onde dá para ir com tantos pontos. Uma fila por custo, lida em ordem. O preço é da casa de chegada, então a primeira vez que uma casa aparece já é a mais barata. Se subir morro passar a custar mais que descer, compare os totais. barra: { casa: true }.
	func alcance(de: int, pontos: int, barra := {}) -> Dictionary:
		var gasto := {de: 0}
		var veio := {}
		var filas := range(pontos + 1).map(func(_g): return [])
		filas[0].append(de)
		for g in pontos + 1:
			for c in filas[g]: # nenhuma casa entra na fila que está sendo lida: o custo é 1 ou mais
				for v in vizinhos[c]:
					var total: int = g + custo[v]
					if total <= pontos and not gasto.has(v) and not barra.has(v):
						gasto[v] = total
						veio[v] = c
						filas[total].append(v)
		return {"custo": gasto, "veio": veio}

	## Do primeiro passo até o destino.
	static func caminho(veio: Dictionary, ate: int) -> Array:
		var casas := []
		while veio.has(ate):
			casas.push_front(ate)
			ate = veio[ate]
		return casas

	## a enxerga b? Cada ponto da linha sai da conta inteira, e não do ponto anterior: por isso a visão vale nos dois sentidos. Bem na divisa de duas casas, basta uma estar aberta.
	func ve(a: int, b: int) -> bool:
		var p := eixo(a)
		var d := eixo(b) - p
		var n := distancia(a, b) if forma == "hex" else maxi(absi(d.x), absi(d.y))
		for i in range(1, n):
			if [1e-6, -1e-6].all(func(k): return not _aberta(p.x + float(d.x * i) / n + k, p.y + float(d.y * i) / n + k * 2)):
				return false
		return true

	func _aberta(q: float, r: float) -> bool: # float, e não Vector2: o Vector2 tem 32 bits e engole o 1e-6
		var a := floori(q + 0.5)
		var b := floori(r + 0.5)
		if forma == "hex":
			var c := floori(0.5 - q - r)
			var da := absf(a - q)
			var db := absf(b - r)
			var dc := absf(c + q + r)
			if da > db and da > dc:
				a = -b - c
			elif db > dc:
				b = -a - c
		return livre(a, b)
