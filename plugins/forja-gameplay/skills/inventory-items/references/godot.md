# Inventory and items no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: regras uma a uma, 9 mil operações sorteadas com censo, save em arquivo JSON e um servidor com dois clientes por ENet no mesmo processo.

Copie quatro arquivos: [demo/item.gd](../demo/item.gd) (a definição), [demo/bolsa.gd](../demo/bolsa.gd) (a lógica, mostrada aqui em cinco blocos), [demo/saque.gd](../demo/saque.gd) (o loot) e [demo/servidor.gd](../demo/servidor.gd), só para jogo em rede. Precisam do Godot 4.4 ou mais novo, por causa do dicionário com tipo e de `list_directory`. As operações devolvem `""` quando deram certo, ou o motivo.

## Definição em Resource (testado em `demo/teste.gd`)

Crie um `.tres` por item em `res://itens/` e carregue tudo no começo, em um autoload: `catalogo = Item.ler_pasta("res://itens")`.

```gdscript demo/item.gd#item
class_name Item
extends Resource
## A definição: uma só para todas as espadas do jogo. O que muda em um exemplar (durabilidade, sorteio) fica na Bolsa.

@export var id: StringName # vai para o save. Não use o nome do arquivo: renomear quebraria os saves
@export var nome: String # chave de tradução
@export var icone: Texture2D
@export_range(1, 999) var pilha := 1
@export_range(0, 1000000) var peso := 0 # inteiro, em gramas
@export var preco := 0
@export var encaixe: StringName # vazio quando não é de vestir
@export var unico := false # cada exemplar tem uid e dados próprios
@export var durabilidade := 1
@export var atributos: Dictionary[StringName, int] # "dano%" é porcentagem
@export var sorteio: Dictionary[StringName, Vector2i] # faixa de cada exemplar: { dano = (0, 5) }
@export var uso: Dictionary[StringName, int] # nome do efeito e número: { cura = 40 }
@export var sobra: StringName # o que fica depois de usar: garrafa vazia

## { id: Item } com todos os .tres da pasta.
static func ler_pasta(pasta: String) -> Dictionary:
	var catalogo := {}
	for arquivo in ResourceLoader.list_directory(pasta): # no jogo exportado, o DirAccess lista "espada.tres.remap" e o load() falha
		if arquivo.get_extension() != "tres":
			continue
		var item: Resource = load(pasta.path_join(arquivo))
		if item.id == &"" or catalogo.has(item.id):
			push_error("%s: id vazio ou repetido (%s)" % [arquivo, item.id])
		else:
			catalogo[item.id] = item
	return catalogo
```

## Bolsa e transação (testado em `demo/teste.gd`)

```gdscript demo/bolsa.gd#bolsa
class_name Bolsa
extends RefCounted
## Mochila, baú, chão, loja e corpo. Uma vaga é {} ou {id, n}; o exemplar único leva também uid e dados.

var catalogo: Dictionary # id -> Item
var vagas: Array[Dictionary] = []
var encaixes: Array # só no corpo: ["arma", "anel", "anel"]
var peso_maximo: int # 0 é sem limite
var moedas := 0
var recusa := ""

## quantas: número de vagas, ou a lista de encaixes do corpo.
func _init(itens: Dictionary, quantas: Variant = 20, limite := 0) -> void:
	catalogo = itens
	peso_maximo = limite
	encaixes = quantas if quantas is Array else []
	vagas.resize(quantas.size() if quantas is Array else quantas)

func peso() -> int:
	return vagas.reduce(func(s: int, p: Dictionary) -> int: return s + (p.n * catalogo[p.id].peso if p else 0), 0)

func quantos(id: StringName) -> int:
	return vagas.reduce(func(s: int, p: Dictionary) -> int: return s + (p.n if p and p.id == id else 0), 0)

## A vaga pode vir da tela ou da rede. No Godot, vagas[-1] é a última, e não um erro.
func ver(v: int) -> Dictionary:
	return vagas[v] if v >= 0 and v < vagas.size() else {}

## Guarda o primeiro motivo. A transação olha isto no fim, então ninguém precisa conferir a resposta de cada passo.
func negar(motivo: String) -> Dictionary:
	if recusa == "":
		recusa = motivo
	return {}

func tirar_da(v: int, n: int = ver(v).get("n", 0)) -> Dictionary:
	var p := ver(v)
	if not p or n < 1 or n > p.n: # -5 "tirado" vira 5 itens de graça
		return negar("quantidade")
	var saiu := p.duplicate(true)
	saiu.n = n
	if n == p.n:
		vagas[v] = {}
	else:
		p.n -= n
	return saiu

## Tira por id, da última vaga para a primeira. Exemplar único só sai se a pessoa escolheu: o uid dele vem em uids.
func tirar(id: StringName, n: int, uids := []) -> Dictionary:
	var falta := n
	var motivo := "falta"
	for v in range(vagas.size() - 1, -1, -1):
		if n < 1 or falta < 1 or vagas[v].get("id") != id:
			continue
		if vagas[v].has("uid") and vagas[v].uid not in uids:
			motivo = "escolha" # tem, e a tela precisa perguntar qual
			continue
		falta -= tirar_da(v, mini(falta, vagas[v].n)).n
	return {"id": id, "n": n} if n > 0 and falta == 0 else negar(motivo)

## Quanto da pilha cabe na vaga v: 0 quando o encaixe é outro ou o item é diferente.
func espaco(v: int, p: Dictionary) -> int:
	if not catalogo.has(p.id) or v < 0 or v >= vagas.size() or (encaixes and catalogo[p.id].encaixe != encaixes[v]):
		return 0
	var aqui := vagas[v]
	if aqui and (aqui.id != p.id or aqui.has("uid") or p.has("uid")):
		return 0
	return catalogo[p.id].pilha - aqui.get("n", 0)

## Põe a pilha inteira, ou recusa. Sem vaga marcada, completa as pilhas que já existem antes de abrir outra.
func por(p: Dictionary, vaga: Variant = null) -> void:
	if not p: # veio de um tirar recusado
		return
	if not catalogo.has(p.get("id")): # receita, sobra ou prêmio com o id errado: recusa tudo, em vez de levar os ingredientes e não dar nada
		negar("item")
		return
	if not p.get("n") is int or p.n < 1: # conferido antes de usar: um erro de script aqui dentro não aborta quem chamou
		negar("quantidade")
		return
	var falta: int = p.n
	var todas: Array = [vaga] if vaga != null else range(vagas.size())
	for v in todas.filter(func(x): return not ver(x).is_empty()) + todas.filter(func(x): return ver(x).is_empty()):
		var n := mini(falta, espaco(v, p))
		if n > 0:
			var nova := p.duplicate(true)
			nova.n = vagas[v].get("n", 0) + n
			vagas[v] = nova
			falta -= n
	if falta != 0:
		negar("cheia")

func copia() -> RefCounted:
	@warning_ignore("incompatible_ternary") # a lista de encaixes ou a quantidade de vagas
	var c: RefCounted = get_script().new(catalogo, encaixes if encaixes else vagas.size(), peso_maximo)
	c.vagas = vagas.duplicate(true)
	c.moedas = moedas
	return c

## Muda uma ou mais bolsas de uma vez. fazer mexe em rascunhos e termina com `return true`; uma recusa no meio joga todos fora.
## Devolve "", o motivo, ou "erro": GDScript não tem exceção, e a função que quebra no meio só devolve null para quem chamou.
static func transacao(bolsas: Array, fazer: Callable) -> String:
	var rascunhos := {}
	for b in bolsas:
		rascunhos[b] = b.copia() # a mesma bolsa nos dois lados vira um rascunho só, senão trocar consigo mesmo duplica
	var feito = fazer.callv(bolsas.map(func(b): return rascunhos[b]))
	for b in rascunhos:
		var r = rascunhos[b]
		if r.recusa:
			return r.recusa
		if r.moedas < 0:
			return "moedas"
		if b.peso_maximo and r.peso() > b.peso_maximo and r.peso() > b.peso(): # quem já está acima do limite ainda pode tirar coisas
			return "pesada"
	if not (feito is bool and feito):
		return "erro"
	for b in rascunhos:
		b.vagas = rascunhos[b].vagas
		b.moedas = rascunhos[b].moedas
	return ""
```

Trocar entre dois jogadores: `Bolsa.transacao([ana, rui], func(a, r): var x = a.tirar_da(3); var y = r.tirar_da(0); r.por(x); a.por(y); return true)`. Sem o `return true` no fim, a resposta é `"erro"` e nada muda. Os dois saem antes de entrar, e a troca funciona até com as mochilas cheias.

## Mover, pegar e arrumar (testado em `demo/teste.gd`)

```gdscript demo/bolsa.gd#mover
## Arrastar e soltar: vaga vazia recebe, pilha igual completa, item diferente troca. n menor que a pilha divide; 0 leva tudo.
static func mover(de, v: int, para, w: int, n := 0) -> String:
	return transacao([de, para], func(a, b) -> bool:
		var p: Dictionary = a.tirar_da(v, n if n else a.ver(v).get("n", 0))
		var outro: Dictionary = b.ver(w)
		if not p or w < 0 or w >= b.vagas.size():
			b.negar("quantidade")
		elif outro and outro.id == p.id and not outro.has("uid") and not p.has("uid"): # completa a pilha, e o que não cabe fica onde estava
			var cabe := mini(p.n, b.espaco(w, p))
			if cabe == 0:
				b.negar("cheia")
				return false
			b.por(p.merged({"n": cabe}, true), w)
			if cabe < p.n:
				a.por(p.merged({"n": p.n - cabe}, true), v)
		elif outro and a.vagas[v]:
			a.negar("ocupada") # só a pilha inteira troca de lugar
		else:
			b.vagas[w] = {}
			a.por(outro, v)
			b.por(p, w)
		return true)

## Leva o que couber e deixa o resto: baú, chão, corpo do inimigo. Devolve quantos foram.
static func pegar(de, v: int, para) -> int:
	var p: Dictionary = de.ver(v)
	if not p:
		return 0
	var cabe := mini(p.n, range(para.vagas.size()).reduce(func(s, w): return s + para.espaco(w, p), 0))
	var cada: int = para.catalogo[p.id].peso
	if cada > 0 and para.peso_maximo > 0:
		cabe = mini(cabe, maxi(0, (para.peso_maximo - para.peso()) / cada))
	var levar := func(a, b) -> bool:
		b.por(a.tirar_da(v, cabe))
		return true
	return cabe if cabe > 0 and transacao([de, para], levar) == "" else 0

## Junta as pilhas e põe em ordem de id.
func arrumar() -> String:
	return transacao([self], func(b) -> bool:
		var tudo: Array = b.vagas.filter(func(p): return not p.is_empty())
		tudo.sort_custom(func(x, y): return str(x.id) < str(y.id) or (x.id == y.id and x.n > y.n))
		b.vagas.fill({})
		for p in tudo:
			b.por(p)
		return true)
```

## Vestir (testado em `demo/teste.gd`)

`Bolsa.new(catalogo, ["arma", "corpo", "anel", "anel"])` cria o corpo.

```gdscript demo/bolsa.gd#equipar
## O corpo é uma Bolsa com encaixes. Procura um vazio; se não há, troca com o primeiro.
static func equipar(mochila, v: int, corpo) -> String:
	var p: Dictionary = mochila.ver(v)
	var servem := range(corpo.vagas.size()).filter(func(w): return p and corpo.espaco_do_tipo(w, p.id))
	if servem.is_empty():
		return "encaixe"
	var livres := servem.filter(func(w): return corpo.vagas[w].is_empty())
	return mover(mochila, v, corpo, (livres if livres else servem)[0])

func espaco_do_tipo(v: int, id: StringName) -> bool:
	return catalogo[id].encaixe != &"" and catalogo[id].encaixe == encaixes[v]

## Sempre do zero: (base + somas) × (1 + porcentos). Somar ao vestir e subtrair ao tirar acumula erro.
static func atributos(base: Dictionary, corpo) -> Dictionary:
	var soma := base.duplicate()
	var porcento := {}
	for p in corpo.vagas:
		if not p or p.get("dados", {}).get("dur", 1) == 0: # quebrado não vale nada
			continue
		for lista: Dictionary in [corpo.catalogo[p.id].atributos, p.get("dados", {}).get("sorteio", {})]:
			for nome in lista:
				var onde := porcento if str(nome).ends_with("%") else soma
				var chave := str(nome).trim_suffix("%")
				onde[chave] = onde.get(chave, 0) + lista[nome]
	for nome in soma:
		soma[nome] = roundi(soma[nome] * (100 + porcento.get(nome, 0)) / 100.0)
	return soma
```

## Usar, fabricar e negociar (testado em `demo/teste.gd`)

```gdscript demo/bolsa.gd#usar
## efeitos: { "cura": [serve, faz] }, dois Callable que recebem o alvo e o número. O item só guarda o nome do efeito.
func usar(v: int, alvo: Variant, efeitos: Dictionary) -> String:
	var uso: Dictionary = catalogo[ver(v).id].uso if ver(v) else {}
	if not uso.keys().any(func(nome): return efeitos[str(nome)][0].call(alvo, uso[nome])):
		return "sem-efeito" # vida cheia não gasta poção
	var sobra := str(catalogo[ver(v).id].sobra)
	var motivo := transacao([self], func(b) -> bool:
		b.tirar_da(v, 1)
		if sobra:
			b.por({"id": sobra, "n": 1}) # a garrafa vazia
		return true)
	if motivo == "":
		for nome in uso:
			efeitos[str(nome)][1].call(alvo, uso[nome])
	return motivo

## Item novo no mundo. Só aqui nasce uid. mundo: { "uid": 0, "sorte": RandomNumberGenerator }; o contador fica no save e nunca volta.
## No baú, passe a sorte dele: senão recarregar troca os atributos da espada.
static func criar(mundo: Dictionary, itens: Dictionary, id: StringName, n := 1, sorte: RandomNumberGenerator = mundo.sorte) -> Array[Dictionary]:
	if not itens.has(id) or not itens[id].unico: # id que não existe segue adiante, e o por() recusa a transação
		return [{"id": id, "n": n}]
	var saida: Array[Dictionary] = []
	for k in n:
		mundo.uid += 1
		var dados := {"dur": itens[id].durabilidade, "sorteio": {}}
		for nome in itens[id].sorteio:
			dados.sorteio[nome] = sorte.randi_range(itens[id].sorteio[nome].x, itens[id].sorteio[nome].y)
		saida.append({"id": id, "n": 1, "uid": mundo.uid, "dados": dados})
	return saida

func _dar(id: StringName, n: int, mundo: Dictionary) -> void:
	var novos := criar(mundo, catalogo, id, n)
	if novos.is_empty(): # criar() quebrou no meio, por um mundo sem a sorte, por exemplo: sem isto, os ingredientes iriam embora por nada
		negar("erro")
	for p in novos:
		por(p)

## receita: { "gasta": { "madeira": 5 }, "da": { "arco": 1 } }. uids: os exemplares que a pessoa escolheu gastar.
func fabricar(receita: Dictionary, mundo: Dictionary, vezes := 1, uids := []) -> String:
	return transacao([self], func(b) -> bool:
		if vezes < 1 or vezes > 999: # sem teto, pedir um bilhão de arcos trava o servidor criando arcos
			b.negar("quantidade")
			return false
		for id in receita.gasta: # tira antes de pôr: a vaga que abre conta
			b.tirar(id, receita.gasta[id] * vezes, uids)
		for id in receita.da:
			b._dar(id, receita.da[id] * vezes, mundo)
		return true)

## O pagar da dialogue-quests: tira o que a missão leva e põe o prêmio de uma vez, ou devolve false sem mexer em nada.
func premiar(premio: Dictionary, mundo: Dictionary, uids := []) -> bool:
	return transacao([self], func(b) -> bool:
		for id in premio.get("leva", {}):
			b.tirar(id, int(premio.leva[id]), uids) # int: o número pode vir de um JSON
		for id in premio.get("da", {}):
			b._dar(id, int(premio.da[id]), mundo)
		b.moedas += int(premio.get("moedas", 0))
		return true) == ""

## Comprar tem sinal 1 e vender tem -1. Vender paga metade, arredondada para baixo por unidade.
static func negociar(cliente, loja, v: int, n: int, sinal: int) -> String:
	return transacao([cliente, loja], func(c, l) -> bool:
		var p: Dictionary = (l if sinal > 0 else c).tirar_da(v, n)
		if not p:
			return false
		var cada: int = l.catalogo[p.id].preco if sinal > 0 else l.catalogo[p.id].preco / 2
		if cada == 0: # item de missão tem preço 0
			c.negar("sem-preco")
		c.moedas -= sinal * cada * n
		l.moedas += sinal * cada * n
		(c if sinal > 0 else l).por(p)
		return true)
```

## Loot com garantia (testado em `demo/teste.gd`)

```gdscript demo/saque.gd#saque
class_name Saque
extends RefCounted
## Loot por peso, com garantia. tabela: { "id", "vezes", "itens": [{ "id", "peso", "n": [1, 3] }, { "peso": 40 }], "garantia": { "id", "em": 50 } }

## Uma sorte por baú: recarregar o save não muda o que tem dentro.
static func sorte_de(semente: int, chave: String) -> RandomNumberGenerator:
	var sorte := RandomNumberGenerator.new()
	sorte.seed = hash("%d|%s" % [semente, chave])
	return sorte

## secas: quantas vezes seguidas a garantia não saiu, por tabela. Fica no save do jogador.
static func sortear(tabela: Dictionary, sorte: RandomNumberGenerator, secas := {}) -> Array[Dictionary]:
	var saida: Array[Dictionary] = []
	var pesos := PackedFloat32Array(tabela.itens.map(func(x): return x.peso))
	for k in tabela.get("vezes", 1):
		var x: Dictionary = tabela.itens[sorte.rand_weighted(pesos)]
		if tabela.has("garantia"):
			var g: Dictionary = tabela.garantia
			var seca: int = secas.get(tabela.id, 0) + 1
			if seca >= g.em:
				x = tabela.itens.filter(func(i): return i.get("id") == g.id)[0]
			secas[tabela.id] = 0 if x.get("id") == g.id else seca # saiu, por sorte ou por garantia: recomeça a conta
		if x.has("id"): # linha sem id é "nada"
			var faixa: Array = x.get("n", [1, 1])
			saida.append({"id": x.id, "n": sorte.randi_range(faixa[0], faixa[1])})
	return saida
```

Para encher um baú, use a mesma sorte nos dois passos: `sorte = Saque.sorte_de(semente, "bau:12")`, sorteie com ela e passe cada linha por `Bolsa.criar(mundo, catalogo, x.id, x.n, sorte)`, que dá `uid` e atributos à espada. Faça isso uma vez, em uma bolsa com vagas de sobra, e guarde a bolsa do baú no save.

## Salvar e carregar (testado em `demo/teste.gd`)

```gdscript demo/bolsa.gd#salvar
func salvar() -> Dictionary:
	return {"moedas": moedas, "vagas": vagas.duplicate(true)}

## Enche a bolsa vazia. mundo: o mesmo de criar(). apelidos: { "id_antigo": "id_novo" }. uids: o mesmo Dictionary para todas as bolsas do save.
## O que não entra volta na lista, e nunca some: item que saiu do jogo, pilha que ficou menor, mochila que encolheu.
func carregar(salvo: Dictionary, mundo: Dictionary, apelidos := {}, uids := {}) -> Array[Dictionary]:
	var fora: Array[Dictionary] = []
	var resto: Array[Dictionary] = []
	moedas = int(salvo.moedas)
	mundo.uid = int(mundo.get("uid", 0)) # se não veio no save, sobe até o maior que aparecer, senão o próximo item repete um número
	for v in salvo.vagas.size():
		var p: Dictionary = salvo.vagas[v].duplicate(true)
		if not p:
			continue
		p.id = apelidos.get(p.id, p.id)
		p.n = int(p.n) # o JSON devolve 5.0
		if p.has("uid"):
			p.uid = int(p.uid)
			if uids.get(p.uid, "") == p.id:
				push_warning("o save tinha duas vezes o mesmo exemplar (%s, uid %d): ficou um só" % [p.id, p.uid]) # cópia de quem achou uma falha
				continue
			mundo.uid = maxi(mundo.uid, p.uid)
			var repetido := uids.has(p.uid)
			if repetido: # dois itens diferentes com o mesmo número: os dois ficam
				mundo.uid += 1
				p.uid = mundo.uid
			uids[p.uid] = "" if repetido else str(p.id)
		if not catalogo.has(p.id):
			fora.append(p) # guarde no save como veio: se o item voltar ao jogo, volta para o jogador
			continue
		var n := mini(p.n, catalogo[p.id].pilha)
		if not _caber(p.merged({"n": n}, true), v):
			resto.append(p)
		elif n < p.n:
			resto.append(p.merged({"n": p.n - n}, true))
	for p in resto: # só depois de cada um ter ocupado a própria vaga
		while p.n > 0 and _caber(p.merged({"n": mini(p.n, catalogo[p.id].pilha)}, true)):
			p.n -= mini(p.n, catalogo[p.id].pilha)
		if p.n > 0:
			fora.append(p)
	return fora

## A cada carga, tente de novo o que estava fora: o espaço abriu, o item voltou ao jogo ou ganhou apelido. Devolve o que continua fora.
func devolver(fora: Array, mundo: Dictionary, apelidos := {}) -> Array[Dictionary]:
	return carregar({"moedas": moedas, "vagas": fora}, mundo, apelidos)

## Sem conferir o peso: baixar o limite em uma atualização não tira nada de ninguém.
func _caber(p: Dictionary, v: Variant = null) -> bool:
	var r = copia()
	r.por(p, v)
	if r.recusa == "":
		vagas = r.vagas
	return r.recusa == ""
```

Carregue o corpo e a mochila com o mesmo `uids`. Junte o que sobrou dos dois com a lista que já estava no save, passe tudo por `mochila.devolver(lista, mundo, apelidos)`, grave o que continuar fora e avise a pessoa. No mesmo save vão `mundo.uid`, `str(mundo.sorte.state)` e a conta `secas` do loot. Quem grava o arquivo é a `save-system`.

## Servidor (testado em `demo/teste.gd`)

Ponha o nó no mesmo caminho no servidor e nos clientes, por exemplo como autoload.

```gdscript demo/servidor.gd#servidor
extends Node
## O mesmo nó, no mesmo caminho, no servidor e em cada cliente. O cliente manda a intenção; só o servidor mexe nas bolsas.

signal respondeu(seq: int, motivo: String, mudou: Dictionary) # seq 0: outra pessoa mexeu em uma bolsa que esta também vê

var bolsas := {} # só no servidor: { "mochila:12": Bolsa, "bau:1": Bolsa }
## As duas são func(quem: int, nome: String) -> bool, e não são a mesma pergunta.
var ve: Callable # a tela dele mostra esta bolsa? A mochila dele, o baú aberto e a loja
var mexe: Callable # pode tirar e pôr de graça? A mochila dele e o baú aberto. A loja, nunca: mover() não cobra
var _vistos := {}
var _seq := 0

func _ready() -> void:
	multiplayer.peer_disconnected.connect(func(quem: int) -> void: _vistos.erase(quem))

## Na tela, de quem entrou e de quem hospeda. item é o uid, ou o id, que ela mostra naquela vaga.
func pedir(de: String, v: int, para: String, w: int, n: int, item: Variant) -> int:
	_seq += 1
	var seq := _seq
	(func() -> void: _pedido.rpc_id(1, seq, de, v, para, w, n, item)).call_deferred() # quem hospeda teria a resposta antes de saber o número do pedido
	return seq

@rpc("any_peer", "call_local", "reliable")
func _pedido(seq: int, de: String, v: int, para: String, w: int, n: int, item: Variant) -> void:
	var quem := multiplayer.get_remote_sender_id() # vem da conexão: nunca aceite o id de dentro do pedido
	if not multiplayer.is_server() or seq <= _vistos.get(quem, 0): # reenvio não faz de novo
		return
	_vistos[quem] = seq
	var motivo := _fazer(quem, de, v, para, w, n, item)
	var todos := multiplayer.get_peers() + PackedInt32Array([1]) # quem hospeda não está em get_peers()
	for outro in todos if motivo == "" else PackedInt32Array([quem]): # recusado também recebe: a tela dele estava velha
		var mudou := {}
		for nome in [de, para]:
			if bolsas.has(nome) and ve.call(outro, nome):
				mudou[nome] = bolsas[nome].vagas
		if outro == quem or mudou:
			_resposta.rpc_id(outro, seq if outro == quem else 0, motivo, mudou)

func _fazer(quem: int, de: String, v: int, para: String, w: int, n: int, item: Variant) -> String:
	for nome in [de, para]:
		if not bolsas.has(nome) or not mexe.call(quem, nome):
			return "alcance"
	var p: Dictionary = bolsas[de].ver(v)
	if not p or str(p.get("uid", p.id)) != str(item): # outra pessoa pegou antes
		return "mudou"
	return bolsas[de].mover(bolsas[de], v, bolsas[para], w, n)

@rpc("authority", "call_local", "reliable")
func _resposta(seq: int, motivo: String, mudou: Dictionary) -> void:
	respondeu.emit(seq, motivo, mudou)
```

A tela chama `pedir(...)`, deixa o ícone apagado e espera `respondeu` com aquele número. Com `seq` 0, foi outra pessoa que mexeu em uma bolsa que esta tela também mostra: só redesenhe. Quem hospeda e joga usa a mesma chamada, e a mochila dela é `mochila:1`. Baú fechado não é mandado a ninguém: `ve` responde não.

`mexe` nunca aceita a loja, porque `mover()` não cobra: com ela ali, um pedido forjado esvazia a prateleira de graça. A compra é outro `@rpc`, com o mesmo cuidado com `seq`, que confere `ve` e chama `Bolsa.negociar()`.

## Só no Godot

- **GDScript não tem exceção.** A função que quebra no meio, por uma receita sem `da` ou um número que veio como texto, para ali e devolve `null`, e quem chamou segue como se nada fosse. Por isso `transacao()` só aceita quem chega ao `return true`, e recusa o resto com `"erro"`. Na sua transação, o `return true` é a última linha, e nunca um atalho no meio.
- **`load()` devolve o mesmo objeto para todo mundo.** Escrever em `item.durabilidade` durante a partida muda todas as espadas. O que varia mora na vaga.
- **O JSON devolve `5.0`,** e o índice ou o `==` com texto falha longe dali. `carregar()` converte com `int()`.
- **O estado do `RandomNumberGenerator` tem 64 bits** e perde os últimos dígitos como número em JSON. Salve `str(sorte.state)` e volte com `int()`.
- **`DirAccess` lista `espada.tres.remap` no jogo exportado.** `ResourceLoader.list_directory` devolve o nome original, segundo a [documentação do 4.8](https://github.com/godotengine/godot/blob/4.8-stable/doc/classes/ResourceLoader.xml), aberta em 30/12/2026.
- **`vagas[-1]` é a última vaga,** e não um erro. Por isso todo índice de fora passa por `ver()`.
- **Não salve a bolsa como `.tres`:** a `save-system` mostra que carregar um arquivo desses roda o script que vier dentro.
