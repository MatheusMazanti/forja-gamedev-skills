# trecho: missoes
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
# fim: missoes
