# Dialogue and quests no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: a cena da `narrative-design` e a da oficina lidas do JSON, tradução com `tr()`, save em arquivo no meio da conversa, seis cenas quebradas e as duas missões do aceite ao prêmio.

Copie [demo/memoria.gd](../demo/memoria.gd), [demo/conversa.gd](../demo/conversa.gd) e [demo/missoes.gd](../demo/missoes.gd). O JSON é um recurso do Godot: `load("res://conversas/oficina.json").data`.

## Memória e condições (testado em `demo/teste.gd`)

```gdscript demo/memoria.gd#memoria
class_name Memoria
extends RefCounted
## O que o mundo lembra, tudo em número: marca (0 ou 1), conta (amizade) e quantas vezes algo aconteceu ("matou:lobo"). Vai inteiro para o save.

static var _termo := RegEx.create_from_string("^(!?)([\\p{L}_][\\p{L}\\p{N}_.:-]*)(?:\\s*(>=|<=|=|>|<)\\s*(-?\\d+))?$")
var valores := {}
var fontes: Array[Callable] = [] # func(nome) -> número, ou null. Para moedas, itens e missões: copiar para cá ficaria velho

func ler(nome: String) -> int:
	for fonte in fontes:
		var x = fonte.call(nome)
		if x != null:
			return int(x)
	return int(valores.get(nome, 0)) # int: o que passou pelo JSON volta como 2.0

func somar(nome: String, n := 1) -> void:
	valores[nome] = int(valores.get(nome, 0)) + n

## "mentiu", "!mentiu", "amizade>=3", e juntas: "peca.pronta e !brigou". O que não dá para entender vale falso.
func vale(se: String) -> bool:
	for parte in se.split(" e ", false):
		var m := _termo.search(parte.strip_edges())
		if m == null:
			push_warning("condição que não dá para entender: \"%s\"" % se)
			return false
		var a := ler(m.get_string(2))
		var b := int(m.get_string(4)) if m.get_string(4) else 1
		var certo := a >= b
		match m.get_string(3):
			"<=": certo = a <= b
			"=": certo = a == b
			">": certo = a > b
			"<": certo = a < b
		if certo == (m.get_string(1) == "!"):
			return false
	return true
```

## A conversa (testado em `demo/teste.gd`)

```gdscript demo/conversa.gd#conversa
class_name Conversa
extends RefCounted
## Toca uma cena no JSON da narrative-design. Cena com defeito termina e devolve o controle; nunca prende o jogador.

var cena: Dictionary
var memoria: RefCounted # Memoria
var fazer: Callable # func(evento: String): executa "aceitar:peca" ou "abrir:loja" na hora
var no := "" # vazio quando acabou
var defeitos: Array[String] = []

## cena: load("res://conversas/oficina.json").data. retomar: o nó que salvar() devolveu; não repete os efeitos da fala.
func _init(uma_cena: Dictionary, uma_memoria: RefCounted, ao_evento := Callable(), retomar := "") -> void:
	cena = uma_cena
	memoria = uma_memoria
	fazer = ao_evento
	if cena.nos.has(retomar):
		no = retomar
	else:
		_ir(cena.inicio)

## {quem, texto, opcoes: [{id, texto}]}, ou {} quando acabou. Sem opções, a tela espera o avancar().
func fala() -> Dictionary:
	if no == "":
		return {}
	var atual: Dictionary = cena.nos[no]
	return {"quem": atual.get("quem", ""), "texto": _texto(no, atual.get("texto", "")),
		"opcoes": _abertas(atual).map(func(o): return {"id": o.id, "texto": _texto(o.id, o.get("texto", ""))})}

func avancar() -> bool:
	if no == "" or not _abertas(cena.nos[no]).is_empty(): # toque duplo não pula uma escolha
		return false
	if cena.nos[no].has("opcoes"):
		_avisar("%s: todas as opções sumiram, e a conversa terminou" % no)
	_ir(cena.nos[no].get("vai", "fim"))
	return true

func escolher(id: String) -> bool:
	for o in _abertas(cena.nos[no]) if no else []: # confere de novo: o ouro pode ter acabado com a escolha na tela
		if o.id == id:
			_efeitos(o)
			_ir(o.get("vai", ""))
			return true
	return false

func salvar() -> Dictionary:
	return {"cena": cena.get("id", ""), "no": no}

func _abertas(de: Dictionary) -> Array:
	var saida := []
	var lista: Array = de.get("opcoes", [])
	for i in lista.size():
		if memoria.vale(lista[i].get("se", "")):
			saida.append({"id": str(i)}.merged(lista[i], true)) # sem id no arquivo, vale a posição
	return saida

func _efeitos(x: Dictionary) -> void:
	if x.has("marca"):
		memoria.valores[x.marca] = 1
	for nome in x.get("soma", {}):
		memoria.somar(nome, int(x.soma[nome]))
	if x.has("evento") and fazer.is_valid():
		fazer.call(x.evento)

func _ir(destino: String) -> void:
	var saltos := 0
	while destino != "fim":
		if not cena.nos.has(destino):
			_avisar("a fala '%s' não existe" % destino)
			break
		var proximo: Dictionary = cena.nos[destino]
		_efeitos(proximo)
		if not proximo.get("desvio", false):
			no = destino
			return
		var abertas := _abertas(proximo) # desvio não aparece na tela: segue a primeira opção que vale
		saltos += 1
		if abertas.is_empty() or saltos > 100: # sem o limite, o jogo congela aqui
			_avisar("%s: %s" % [destino, "desvios em círculo" if abertas else "nenhum desvio serve"])
			break
		_efeitos(abertas[0])
		destino = abertas[0].get("vai", "")
	no = ""
	memoria.somar("falou:%s" % cena.get("id", "")) # defeito ou não, toda conversa termina

## Traduz e só depois troca {engrenagem} pelo número: cada idioma põe o número onde precisa.
func _texto(chave: String, original: String) -> String:
	var completa := "%s.%s" % [cena.get("id", ""), chave]
	var saida := tr(completa) # sem tradução, tr() devolve a própria chave
	if saida == completa:
		saida = original
	for m in RegEx.create_from_string("\\{([^{}]+)\\}").search_all(saida):
		saida = saida.replace(m.get_string(), str(memoria.ler(m.get_string(1))))
	return saida

func _avisar(mensagem: String) -> void:
	defeitos.append(mensagem)
	push_warning("conversa %s: %s" % [cena.get("id", "?"), mensagem])
```

## As missões (testado em `demo/teste.gd`)

```gdscript demo/missoes.gd#missoes
class_name Missoes
extends RefCounted
## Etapas, objetivos contados, falha, prêmio uma vez só e diário. O save guarda só o que não dá para calcular.

var defs := {} # id -> definição
var memoria: RefCounted # Memoria
var feitas := {}
var novas: Array[Array] = [] # [id, "aceita" | "etapa" | "pronta" | "entregue" | "falhou"]: a tela esvazia uma vez por quadro

## lista: load("res://missoes.json").data. salvo: o que salvar() devolveu.
func _init(lista: Array, uma_memoria: RefCounted, salvo := {}) -> void:
	for d in lista:
		defs[d.id] = d
	memoria = uma_memoria
	feitas = salvo.duplicate(true)
	memoria.fontes.append(ler) # "peca.pronta" passa a valer em qualquer condição, inclusive nas conversas

## peca.ativa, peca.pronta... e peca.achar, o nome da etapa atual. null para o que não é missão.
func ler(nome: String) -> Variant:
	var partes := nome.split(".")
	if partes.size() < 2 or not defs.has(partes[0]):
		return null
	var f: Dictionary = feitas.get(partes[0], {})
	if partes[1] == "vezes":
		return f.get("vezes", 0)
	if partes[1] in ["bloqueada", "disponivel"]: # só aqui o "se" da outra missão é lido: duas que se excluem não ficam perguntando uma para a outra sem fim
		return int(estado(partes[0]) == partes[1])
	if f.get("estado") == "ativa":
		return int(partes[1] in [estado(partes[0]), etapa(partes[0]).id])
	return int(f.get("estado") == partes[1])

## bloqueada, disponivel, ativa, pronta, entregue ou falhou.
func estado(id: String) -> String:
	var def: Dictionary = defs[id]
	var f: Dictionary = feitas.get(id, {})
	if f.get("estado") == "ativa":
		return "pronta" if etapa(id) == def.etapas[-1] and completa(id) else "ativa"
	if f and not def.get("repete", false):
		return f.estado
	return "disponivel" if memoria.vale(def.get("se", "")) else "bloqueada"

func etapa(id: String) -> Dictionary: # por id: a versão nova pode ter posto uma etapa no meio
	for e in defs[id].etapas:
		if e.id == feitas[id].etapa:
			return e
	return defs[id].etapas[0]

## O contador do mundo nunca zera. Cada objetivo desconta o que já estava lá no aceite, a não ser que diga "antes": true.
func progresso(id: String) -> Array:
	return etapa(id).objetivos.map(func(o: Dictionary) -> Dictionary:
		return {"id": o.id, "n": int(o.n), "feito": clampi(memoria.ler(o.conta) - int(feitas[id].base.get(o.id, 0)), 0, int(o.n))})

func completa(id: String) -> bool:
	return progresso(id).all(func(o): return o.feito >= o.n)

func aceitar(id: String) -> bool:
	if not defs.has(id) or estado(id) != "disponivel":
		return false
	var velha: Dictionary = feitas.get(id, {"ordem": feitas.size(), "vezes": 0})
	feitas[id] = {"ordem": velha.ordem, "vezes": velha.vezes, "estado": "ativa", "avisada": false, "falhas": memoria.ler(defs[id].get("falha", ""))}
	_comecar(id, defs[id].etapas[0])
	novas.append([id, "aceita"])
	atualizar() # o que já foi feito pode completar etapas na hora
	return true

func _comecar(id: String, e: Dictionary) -> void:
	feitas[id].etapa = e.id
	feitas[id].base = {}
	for o in e.objetivos:
		if not o.get("antes", false):
			feitas[id].base[o.id] = memoria.ler(o.conta)

## Tudo o que acontece no jogo passa por aqui: registrar("matou:lobo").
func registrar(evento: String, n := 1) -> void:
	memoria.somar(evento, n)
	atualizar()

## Chame uma vez por quadro: item que entrou ou saiu da mochila e conversa que acabou não avisam ninguém.
func atualizar() -> void:
	for id in feitas:
		var f: Dictionary = feitas[id]
		if not defs.has(id) or f.estado != "ativa": # missão que saiu do jogo continua no save, parada
			continue
		var def: Dictionary = defs[id]
		if def.has("falha") and memoria.ler(def.falha) > f.falhas:
			f.estado = "falhou"
			novas.append([id, "falhou"])
			continue
		for k in def.etapas.size(): # com teto: duas etapas de mesmo id não congelam o jogo
			if not completa(id) or etapa(id) == def.etapas[-1]:
				break
			_comecar(id, def.etapas[def.etapas.find(etapa(id)) + 1])
			novas.append([id, "etapa"])
		var pronta := estado(id) == "pronta"
		if pronta and not f.avisada:
			novas.append([id, "pronta"])
		f.avisada = pronta # vendeu a engrenagem: deixa de estar pronta, e avisa de novo quando voltar a estar

## pagar(premio) dá tudo e devolve true, ou não dá nada e devolve false (mochila cheia): aí a missão continua pronta.
func entregar(id: String, pagar: Callable) -> bool:
	if not defs.has(id) or estado(id) != "pronta":
		return false
	feitas[id].estado = "entregue" # antes de pagar: se o prêmio disparar outro entregar(), ele encontra a porta fechada
	if pagar.call(defs[id].get("premio", {})) != true:
		feitas[id].estado = "ativa"
		return false
	feitas[id].vezes += 1
	novas.append([id, "entregue"])
	return true

## Para a tela do diário, na ordem em que foram aceitas. Os textos saem por chave: missao.peca.achar.engrenagens.
func diario() -> Array:
	var ids := feitas.keys().filter(func(id): return defs.has(id))
	ids.sort_custom(func(a, b): return feitas[a].ordem < feitas[b].ordem)
	return ids.map(func(id: String) -> Dictionary:
		var agora: String = estado(id) if feitas[id].estado == "ativa" else feitas[id].estado
		var linha := {"id": id, "estado": agora, "titulo": _texto("missao.%s" % id, defs[id].titulo), "etapa": "", "objetivos": []}
		if feitas[id].estado == "ativa":
			var e := etapa(id)
			linha.etapa = _texto("missao.%s.%s" % [id, e.id], e.texto)
			linha.objetivos = progresso(id)
			for k in e.objetivos.size():
				linha.objetivos[k]["texto"] = _texto("missao.%s.%s.%s" % [id, e.id, e.objetivos[k].id], e.objetivos[k].texto)
		return linha)

func _texto(chave: String, original: String) -> String:
	var saida := tr(chave)
	return original if saida == chave else saida

func salvar() -> Dictionary:
	return feitas.duplicate(true)
```

## Ligar tudo (testado em `demo/teste.gd`)

Um autoload. O inventário preenche `fato` e `pagar`: com a `Bolsa` da `inventory-items`, são `func(nome): return mochila.quantos(nome) if mochila.catalogo.has(nome) else null` e `func(premio): return mochila.premiar(premio, mundo)`.

```gdscript demo/jogo.gd#jogo
extends Node
## Autoload "Jogo": a memória, as missões e a conversa aberta.
signal mudou # a tela desenha conversa.fala() de novo; {} fecha a caixa
signal novidade(id: String, que: String) # "Missão atualizada"

var memoria: Memoria
var missoes: Missoes
var conversa: Conversa
var cena := ""
## O inventário troca as duas. fato("engrenagem") devolve quantas há, ou null se o nome não é dele. pagar tira, dá e devolve true, ou não mexe em nada.
var fato := func(_nome: String) -> Variant: return null
var pagar := func(_premio: Dictionary) -> bool:
	push_error("Jogo.pagar não foi ligado ao inventário")
	return false

## defs: load("res://missoes.json").data. salvo: o que salvar() devolveu.
func comecar(defs: Array, salvo := {}) -> void:
	memoria = Memoria.new()
	memoria.valores = salvo.get("valores", {}).duplicate()
	memoria.fontes.append(func(nome: String) -> Variant: return fato.call(nome))
	missoes = Missoes.new(defs, memoria, salvo.get("missoes", {}))
	conversa = null
	if salvo.get("no", ""):
		falar(salvo.cena, salvo.no)

func _process(_dt: float) -> void:
	if missoes == null:
		return
	missoes.atualizar()
	var lote := missoes.novas.duplicate() # quem ouve pode disparar outras
	missoes.novas.clear()
	for n in lote:
		novidade.emit(n[0], n[1])

func falar(caminho: String, retomar := "") -> void:
	cena = caminho
	conversa = Conversa.new(load(caminho).data, memoria, _fazer, retomar)
	mudou.emit()

func escolher(id: String) -> void:
	if conversa and conversa.escolher(id):
		mudou.emit()

func avancar() -> void:
	if conversa and conversa.avancar():
		mudou.emit()

func _fazer(evento: String) -> void:
	var partes := evento.split(":")
	match partes[0]:
		"aceitar": missoes.aceitar(partes[1])
		"entregar": missoes.entregar(partes[1], pagar)
		_: push_warning("evento '%s' da conversa: ninguém sabe o que fazer com ele" % evento) # abrir loja, tocar animação: acrescente aqui

func salvar() -> Dictionary:
	return {"valores": memoria.valores, "missoes": missoes.salvar(), "cena": cena, "no": conversa.no if conversa else ""}
```

A tela desenha `conversa.fala()`, chama `escolher(id)` ou `avancar()` e desenha de novo. `{}` fecha a caixa.

## Traduzir (testado em `demo/teste.gd`)

`node scripts/missoes.mjs missoes.json oficina.json --textos > textos.csv` faz o CSV que o Godot importa: a primeira coluna é a chave, e a que começa com `_` é só comentário ([documentação](https://github.com/godotengine/godot-docs/blob/master/tutorials/i18n/localization_using_spreadsheets.rst), aberta em 30/12/2026). Acrescente uma coluna por idioma e ligue os `.translation` em *Project Settings → Localization*. O código usa `tr()` com a chave e, sem tradução nenhuma, mostra o texto do JSON.

Importe também a coluna do idioma original. Só com a de inglês, quem joga em português vê a conversa em inglês: antes de desistir, o `tr()` tenta o idioma reserva do projeto, que de fábrica é `en`.

## Só no Godot

- **`load()` do JSON devolve sempre o mesmo dicionário.** Mudar a cena durante o jogo muda para todo mundo. O estado fica em `Memoria` e em `Missoes`.
- **Todo número do JSON é `float`.** Sem o `int()` de `ler()`, a fala sai "Você tem 2.0 de 3".
- **`JSON.stringify` põe as chaves em ordem alfabética.** Por isso o diário ordena por `ordem`.
- **Memória nova a cada carga.** `Missoes.new()` se registra na memória que recebe: com a memória velha, a missão velha continua respondendo.
- **`fazer` com lambda:** ela copia as variáveis locais no momento em que é criada. Guarde o que muda em um objeto ou em um campo do nó.
