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

func _init(uns_dados: Dictionary, estado: Dictionary) -> void:
	dados = uns_dados
	e = estado
	grade = Grade.new(dados.mapa) if dados.has("mapa") else null

static func nova(uns_dados: Dictionary, semente: int):
	var m = new(uns_dados, {"versao": uns_dados.versao, "sorte": semente & 0xFFFFFFFF, "rodada": 0, "vez": [], "pilha": [], "espera": {}, "fim": "", "copias": [], "unidades": {}})
	for b in uns_dados.unidades:
		var t: Dictionary = uns_dados.tipos[b.tipo]
		var u := {"id": b.id, "tipo": b.tipo, "lado": b.lado, "em": b.get("em", -1), "vida": t.vida, "bloqueio": 0, "energia": 0, "passos": 0, "reacao": 1 if t.has("reacoes") else 0, "agiu": 0, "demora": 0, "quando": 10000 / t.vel}
		for nome in uns_dados.estados:
			u[nome] = 0 # todo campo nasce aqui, com zero. Criar ou apagar campo depois mudaria a ordem deles
		var compra := []
		for acao in t.get("baralho", []): # cada cópia da carta é uma, e a mão guarda o número dela
			compra.append(m.e.copias.size())
			m.e.copias.append({"acao": acao, "custo": uns_dados.acoes[acao].custo})
		u.merge({"compra": m.embaralhar(compra), "mao": [], "descarte": [], "exilio": []})
		m.e.unidades[b.id] = u
	m.limpar()
	m.inicio = m.e.unidades.duplicate(true) # a tela parte daqui e toca m.fatos: a primeira mão chega carta por carta
	m.resolver()
	return m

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

## O que a tela vai mostrar. "muda" leva todo campo de boneco que mudou desde o fato anterior: nada muda sem a tela saber.
func fato(tipo: String, extra := {}) -> void:
	if explorar:
		return
	var muda := {}
	for k in range(contados, diario.size()):
		var alvo: Dictionary = diario[k][0]
		if alvo.has("lado"):
			muda.get_or_add(alvo.id, {})[diario[k][1]] = alvo[diario[k][1]]
	contados = diario.size()
	fatos.append({"tipo": tipo, "muda": muda}.merged(extra))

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
	if diario.slice(contados).any(func(x): return x[0].has("lado")):
		fato("ajuste") # efeito novo que mudou um boneco e esqueceu de avisar
	historico.append({"cmd": cmd, "diario": diario, "revelou": revelou})
	return {"ok": true, "motivo": "", "fatos": fatos}

func desfazer() -> Dictionary:
	if historico.is_empty():
		return {}
	var h: Dictionary = historico.pop_back()
	voltar(h.diario)
	return h.cmd

## Para o jogador: só volta o que não sorteou, não comprou carta e não passou a vez. Senão, desfazer vira espiar.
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
		else:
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
	if explorar:
		if explorar.i == explorar.roteiro.size():
			for k in bons.slice(1):
				explorar.fila.append(explorar.roteiro + [k])
			explorar.roteiro.append(bons[0])
		var k: int = explorar.roteiro[explorar.i]
		explorar.i += 1
		explorar.peso *= pesos[k] / float(total)
		return k
	var x := sortear() % total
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

## Por que não vale mirar aí: "" quando vale.
func mira(u: Dictionary, def: Dictionary, alvo: Variant) -> String:
	var quer: String = def.get("alvo", "inimigo")
	if quer == "eu" or quer == "todos":
		return "" if alvo is String and alvo == "" else "alvo"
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
	return "energia" if x.custo > u.energia else mira(u, x.def, c.get("alvo"))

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
			for alvo in [""] + e.unidades.keys():
				var c := {"tipo": "agir", "quem": quem, "alvo": alvo}.merged(x)
				if validar(c) == "":
					saida.append(c)
		for para in destinos(u).casas:
			saida.append({"tipo": "mover", "quem": quem, "para": para})
	return saida

## Todos os resultados possíveis de um comando, cada um com o peso dele. Joga de verdade e desfaz: a prévia e o golpe não têm como discordar.
func ramos(cmd: Dictionary, ler: Callable, limite := 256) -> Array[Dictionary]:
	var saida: Array[Dictionary] = []
	var fila: Array[Array] = [[]]
	while fila and saida.size() < limite:
		var este := {"roteiro": fila.pop_back(), "i": 0, "peso": 1.0, "fila": fila}
		explorar = este
		var r := fazer(cmd)
		if r.ok:
			saida.append({"peso": este.peso, "valor": ler.call()})
			desfazer()
	explorar = {}
	return saida

## Para a tela, antes de confirmar: { "b1": { "chance": 0.7, "min": 2, "max": 4, "cai": 0.2 } }. Perda negativa é cura.
## Para na pergunta ao adversário: a resposta é dele.
func prever(cmd: Dictionary) -> Dictionary:
	var r := {}
	if validar(cmd) != "":
		return r
	var vidas := func() -> Array: return e.unidades.values().map(func(u): return u.vida)
	var antes: Array = vidas.call()
	var ids: Array = e.unidades.keys()
	for ramo in ramos(cmd, vidas):
		for k in ids.size():
			var perde: int = antes[k] - ramo.valor[k]
			if perde == 0:
				continue
			var x: Dictionary = r.get_or_add(ids[k], {"chance": 0.0, "min": perde, "max": perde, "cai": 0.0})
			x.chance += ramo.peso
			x.min = mini(x.min, perde)
			x.max = maxi(x.max, perde)
			x.cai += ramo.peso if ramo.valor[k] == 0 else 0.0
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

func cmd_mover(c: Dictionary) -> void: # casa a casa, para a reação caber no meio
	empilhar(Grade.caminho(destinos(e.unidades[c.quem]).veio, c.para).map(func(casa): return {"tipo": "passo", "quem": c.quem, "casa": casa}))

func cmd_agir(c: Dictionary) -> void:
	var u: Dictionary = e.unidades[c.quem]
	var x := uso(u, c)
	mudar(u, "energia", u.energia - x.custo)
	mudar(u, "demora", u.demora + x.def.get("tempo", 100))
	if c.has("carta"): # sai da mão antes do efeito: "compre 2" com a mão cheia já conta esta vaga
		var destino := "exilio" if x.def.get("exila", false) else "descarte"
		mudar(u, "mao", u.mao.filter(func(k): return k != c.carta))
		mudar(u, destino, u[destino] + [c.carta])
	fato("agiu", {"quem": c.quem, "acao": e.copias[c.carta].acao if c.has("carta") else c.acao, "alvo": c.alvo})
	lancar(x.def, c.quem, c.alvo)

func cmd_passar(c: Dictionary) -> void:
	empilhar([{"tipo": "fimDaVez", "quem": c.quem}])

func cmd_responder(c: Dictionary) -> void:
	var contra: String = e.espera.contra
	mudar(e, "espera", {})
	if c.reacao != "":
		empilhar([{"tipo": "reagir", "quem": c.quem, "contra": contra, "reacao": c.reacao}])

## Põe na pilha os efeitos de uma ação, carta ou reação, para cada alvo.
func lancar(def: Dictionary, de: String, alvo: String, reagindo := false) -> void:
	var u: Dictionary = e.unidades[de]
	var alvos := [alvo]
	match def.get("alvo", "inimigo"):
		"eu": alvos = [de]
		"todos": alvos = inimigos(u).filter(func(x): return grade == null or not def.has("alcance") or grade.distancia(u.em, x.em) <= def.alcance).map(func(x): return x.id)
	var lista := []
	for em in alvos:
		for x in def.faz:
			lista.append(x.merged({"de": de, "em": em, "reagindo": reagindo}, true))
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
	var novos := {"energia": t.energia, "passos": t.get("passos", 0), "reacao": 1 if t.has("reacoes") else 0, "bloqueio": 0, "demora": 0}
	for campo in novos:
		mudar(u, campo, novos[campo])
	fato("comecou", {"quem": x.quem})
	if t.has("mao"):
		empilhar([{"tipo": "comprar", "em": x.quem, "n": t.mao}])

func ef_fimDaVez(x: Dictionary) -> void:
	var u: Dictionary = e.unidades[x.quem]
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
	empilhar(dores)

func ef_passo(x: Dictionary) -> void:
	var u := vivo(x.quem)
	if not u: # caiu no meio do caminho
		return
	mudar(u, "passos", u.passos - grade.custo[x.casa])
	mudar(u, "em", x.casa)
	fato("andou", {"quem": x.quem, "casa": x.casa})
	empilhar(inimigos(u).map(func(i): return {"tipo": "janela", "quando": "passo", "quem": i.id, "contra": x.quem}))

func ef_golpe(x: Dictionary) -> void:
	var a := vivo(x.de)
	if not a or not vivo(x.em):
		return
	if not x.has("avisado"): # volta para a pilha, embaixo da reação
		empilhar([{"tipo": "janela", "quando": "antes", "quem": x.em, "contra": x.de}, x.merged({"avisado": true})])
		return
	var depois := [] if x.reagindo else [{"tipo": "janela", "quando": "depois", "quem": x.em, "contra": x.de}] # ninguém revida um revide
	if escolha([x.chance, 100 - x.chance]) == 1:
		fato("errou", {"quem": x.de, "alvo": x.em})
		empilhar(depois)
		return
	var iguais := range(x.dano[0], x.dano[1] + 1).map(func(_k): return 1)
	var n: int = x.dano[0] + escolha(iguais)
	for nome in dados.estados:
		if a[nome] > 0:
			n = n * dados.estados[nome].get("forca", 100) / 100
	empilhar([{"tipo": "dano", "em": x.em, "n": n}] + x.get("mais", []).map(func(y): return y.merged({"de": x.de, "em": x.em}, true)) + depois)

## O momento de reagir: antes do golpe, depois dele, ou a cada passo na área vigiada.
func ef_janela(x: Dictionary) -> void:
	var u := vivo(x.quem)
	if not u or u.reacao < 1 or not vivo(x.contra): # cada um reage uma vez por rodada
		return
	var todas: Dictionary = tipo(u).reacoes
	var opcoes := todas.keys().filter(func(nome): return todas[nome].quando == x.quando and (todas[nome].get("alvo", "") == "eu" or mira(u, todas[nome], x.contra) == ""))
	if opcoes.is_empty():
		return
	if not opcoes.any(func(nome): return todas[nome].get("pergunta", false)):
		empilhar([{"tipo": "reagir", "quem": x.quem, "contra": x.contra, "reacao": opcoes[0]}])
		return
	mudar(e, "espera", {"quem": x.quem, "contra": x.contra, "opcoes": opcoes}) # a partida para aqui, com a pilha guardada, até vir o comando "responder"
	revelou = true
	fato("pergunta", e.espera)

func ef_reagir(x: Dictionary) -> void:
	var u: Dictionary = e.unidades[x.quem]
	mudar(u, "reacao", u.reacao - 1)
	revelou = true
	fato("reagiu", {"quem": x.quem, "contra": x.contra, "reacao": x.reacao})
	lancar(tipo(u).reacoes[x.reacao], x.quem, x.contra, true)

func ef_anular(_x: Dictionary) -> void: # o que está embaixo da reação é o golpe que ela interrompeu
	mudar(e, "pilha", e.pilha.slice(0, -1))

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
		return
	mudar(e, "pilha", [])
	mudar(e, "fim", restam[0].lado)
	fato("fim", {"lado": e.fim})

func ef_cura(x: Dictionary) -> void:
	var t := vivo(x.em)
	if t:
		mudar(t, "vida", mini(tipo(t).vida, t.vida + x.n))
		fato("curou", {"quem": x.em, "n": x.n})

func ef_soma(x: Dictionary) -> void: # bloqueio, energia, veneno, fraco
	var t := vivo(x.em)
	if t:
		mudar(t, x.campo, t.get(x.campo, 0) + x.n)
		fato("somou", {"quem": x.em, "campo": x.campo, "n": x.n})

func ef_comprar(x: Dictionary) -> void:
	var u := vivo(x.em)
	for k in x.n if u else 0:
		if u.compra.is_empty():
			mudar(u, "compra", embaralhar(u.descarte))
			mudar(u, "descarte", [])
		if u.compra.is_empty() or u.mao.size() >= 10:
			return
		var carta: int = u.compra[-1]
		mudar(u, "compra", u.compra.slice(0, -1))
		mudar(u, "mao", u.mao + [carta])
		revelou = true
		fato("comprou", {"quem": x.em, "carta": carta})

# trecho: empurrar
## Empurra o alvo n casas para longe de quem bateu de perto. Parede, beirada do mapa ou outro boneco no caminho: para ali e leva 2 de dano.
func ef_empurrar(x: Dictionary) -> void:
	var alvo := vivo(x.em)
	if not alvo: # o golpe que veio antes já derrubou
		return
	var de := grade.eixo(e.unidades[x.de].em)
	var em := grade.eixo(alvo.em)
	for i in range(1, x.n + 1):
		var p := em + (em - de) * i
		var casa := grade.casa(p.x, p.y)
		if not grade.livre(p.x, p.y) or vivos().any(func(u): return u.em == casa):
			empilhar([{"tipo": "dano", "em": x.em, "n": 2}]) # o dano é outro efeito: a morte, a vez e o fim já estão lá
			return
		mudar(alvo, "em", casa)
		fato("empurrado", {"quem": x.em, "casa": casa})
# fim: empurrar

## Um número que resume o estado. Igual nas três engines, para achar em que comando duas partidas se separaram.
func resumo() -> int:
	var texto := func(x: Variant) -> String: return ",".join(x.map(func(y): return str(y))) if x is Array else str(x)
	var partes := [str(e.sorte), str(e.rodada), texto.call(e.vez), str(e.pilha.size()), e.espera.get("quem", ""), e.fim]
	for c in e.copias:
		partes.append(str(c.custo))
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
	var vizinhos: Array[Array] = []

	func _init(mapa: Dictionary) -> void:
		forma = mapa.get("forma", "quadrada")
		largura = mapa.largura
		custo = mapa.custo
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
		var y := c / largura
		var x := c % largura
		return Vector2i(x - (y - (y & 1)) / 2 if forma == "hex" else x, y)

	func casa(q: int, r: int) -> int:
		var x := q + (r - (r & 1)) / 2 if forma == "hex" else q
		return -1 if x < 0 or x >= largura or r < 0 or r >= altura else r * largura + x # sem isto, sair pela direita entra na linha de baixo

	func livre(q: int, r: int) -> bool:
		var c := casa(q, r)
		return c >= 0 and custo[c] > 0 # vetor[-1] é o último, e não um erro

	func distancia(a: int, b: int) -> int:
		var d := eixo(b) - eixo(a)
		match forma:
			"quadrada": return absi(d.x) + absi(d.y)
			"diagonal": return maxi(absi(d.x), absi(d.y))
		return (absi(d.x) + absi(d.y) + absi(d.x + d.y)) / 2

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
