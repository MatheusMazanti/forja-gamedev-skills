# trecho: carteira
extends RefCounted
## Para jogo sem servidor: o crédito e o token da compra vão juntos para o disco, antes de a loja ser avisada.

var dados := {"gemas": 0.0, "compras": {}} # token -> produto
var caminho: String
var gravar: Callable # Salvar.gravar, de save-system: func(caminho, dados) -> Error
var valem: Dictionary # {"gemas_100": 100.0}; o que não dá gema fica em 0

func _init(onde: String, como_gravar: Callable, quanto_vale: Dictionary) -> void:
	caminho = onde
	gravar = como_gravar
	valem = quanto_vale

func entregar(compra: Dictionary) -> bool:
	if dados.compras.has(compra.purchase_token):
		return true # já creditada: faltou só confirmar na loja
	var antes := dados.duplicate(true)
	dados.compras[compra.purchase_token] = compra.product_ids[0]
	for produto: String in compra.product_ids:
		dados.gemas += valem.get(produto, 0.0) * compra.get("quantity", 1)
	for i in 2: # save-system guarda o arquivo anterior como cópia: grave duas vezes, para a cópia também conhecer a compra
		if gravar.call(caminho, dados) != OK:
			dados = antes
			return false
	return true

func tem(produto: String) -> bool: # só para permanente e assinatura
	return produto in dados.compras.values()

func devolvida(produto: String) -> void: # ligue ao sinal mudou, quando o produto vira LIVRE
	if valem.has(produto): # consumível: apagar o id deixaria a mesma compra creditar outra vez
		return
	for token: String in dados.compras.keys():
		if dados.compras[token] == produto:
			dados.compras.erase(token)
	gravar.call(caminho, dados)
# fim: carteira
