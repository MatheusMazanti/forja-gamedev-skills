--!strict
-- A loja paga com a moeda do jogo. O cliente diz só o que quer e quantos: preço e saldo são do servidor.

local Vendas = {}

function Vendas.comprar(
	dados: any,
	catalogo: { [string]: { nome: string, preco: number } },
	id: string,
	quantidade: number
): (boolean, string)
	local item = catalogo[id]
	if not item then
		return false, "item inexistente"
	end
	if not (quantidade >= 1 and quantidade % 1 == 0) then
		return false, "quantidade inválida" -- negativa, ela devolveria moedas
	end
	local total = item.preco * quantidade
	if not (total <= dados.moedas) then
		return false, "moedas insuficientes"
	end
	dados.moedas -= total
	dados.itens[id] = (dados.itens[id] or 0) + quantidade
	return true, "comprado"
end

return Vendas
