# trecho: jogo
extends Node
## Autoload "Jogo": a memória, as missões e a conversa aberta.
# fim: jogo

# Só para a bancada, que roda sem importar o projeto: no seu, os três class_name já bastam.
const Memoria := preload("res://demo/memoria.gd")
const Conversa := preload("res://demo/conversa.gd")
const Missoes := preload("res://demo/missoes.gd")

# trecho: jogo

signal mudou # a tela desenha fala() de novo; {} fecha a caixa
signal novidade(id: String, que: String) # "Missão atualizada"

var memoria: Memoria
var missoes: Missoes
var conversa: Conversa
var cena := ""
var defeitos: Array[String] = [] # eventos da conversa que foram recusados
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
	else:
		mudou.emit() # carregou um save com a caixa aberta: sem isto, ela fica presa na tela

## O que a tela mostra agora, com ou sem conversa.
func fala() -> Dictionary:
	return conversa.fala() if conversa else {}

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
	var id := (evento + ":").split(":")[1]
	var certo := false
	match evento.split(":")[0]: # abrir loja, tocar animação: acrescente aqui
		"aceitar": certo = missoes.aceitar(id)
		"entregar": certo = missoes.entregar(id, pagar) or memoria.ler(id + ".pronta") == 1 # pronta e recusada é mochila cheia, e a próxima fala trata disso
		"cobrar": certo = int(id) > 0 and pagar.call({"moedas": -int(id)}) == true
	if not certo:
		defeitos.append(evento)
		push_warning("evento '%s' da conversa, recusado: missão que não está disponível ou pronta, moedas que faltam, ou nome que ninguém conhece" % evento)

func salvar() -> Dictionary:
	return {"valores": memoria.valores.duplicate(), "missoes": missoes.salvar(), "cena": cena, "no": conversa.no if conversa else ""}
# fim: jogo
