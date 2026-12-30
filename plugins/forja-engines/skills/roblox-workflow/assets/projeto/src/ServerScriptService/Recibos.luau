--!strict
-- O recibo de um Developer Product: entrega uma vez, e só diz "entregue" com a compra gravada.
-- Conta pura: quem chama traz os dados abertos do jogador e a função que grava.
local copiar = require("./LojaFalsa").copiar

export type Recibo = { PurchaseId: string, ProductId: number }
export type Entrega = (dados: any, recibo: Recibo) -> () -- muda só "dados" e não espera

local Recibos = {}

Recibos.GUARDAR = 200 -- quantos PurchaseId ficam nos dados

-- true: responda PurchaseGranted. false: responda NotProcessedYet, e o recibo volta depois.
function Recibos.processar(
	dados: any,
	recibo: Recibo,
	entregas: { [number]: Entrega },
	gravar: () -> boolean,
	avisar: (string) -> ()
): boolean
	local feitos: { string } = dados.recibos
	if not table.find(feitos, recibo.PurchaseId) then
		local entregar = entregas[recibo.ProductId]
		if not entregar then
			avisar(`produto {recibo.ProductId} sem entrega: a compra {recibo.PurchaseId} fica pendente`)
			return false
		end
		local antes = copiar(dados)
		local certo, erro = pcall(entregar, dados, recibo)
		if not certo then
			table.clear(dados) -- desfaz a entrega pela metade
			for campo, valor in antes do
				dados[campo] = valor
			end
			avisar(`entrega do produto {recibo.ProductId}: {erro}`)
			return false
		end
		table.insert(feitos, recibo.PurchaseId)
		if #feitos > Recibos.GUARDAR then
			table.remove(feitos, 1)
		end
	end
	return gravar() -- grava também quando o recibo já estava na lista: a gravação anterior pode ter falhado
end

return Recibos
