# trecho: memoria
class_name Memoria
extends RefCounted
## O que o mundo lembra, tudo em número: marca (0 ou 1), conta (amizade) e quantas vezes algo aconteceu ("matou:lobo"). Vai inteiro para o save.

static var _termo := RegEx.create_from_string("^(!?)([\\p{L}_][\\p{L}\\p{N}_.:-]*)(?:\\s*(>=|<=|=|>|<)\\s*(-?\\d+))?$")
var valores := {}
var fontes: Array[Callable] = [] # func(nome) -> número, ou null. Para moedas, itens e missões: copiar para cá ficaria velho

func de_fonte(nome: String) -> Variant:
	for fonte in fontes:
		var x = fonte.call(nome)
		if x != null:
			return x
	return null

func ler(nome: String) -> int:
	var x = de_fonte(nome)
	return int(x if x != null else valores.get(nome, 0)) # int: o que passou pelo JSON volta como 2.0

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
# fim: memoria
