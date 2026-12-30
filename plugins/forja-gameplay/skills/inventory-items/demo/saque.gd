# trecho: saque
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
# fim: saque
