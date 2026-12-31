--!strict
-- Um DataStore de memória, com a mesma chamada UpdateAsync. Serve ao Studio e aos testes:
-- o DataStore de verdade, no Studio, é o mesmo do jogo publicado.

local LojaFalsa = {}
LojaFalsa.__index = LojaFalsa

-- Como o DataStore, guarda uma cópia, e não a tabela que está na memória do jogo.
local function copiar(valor: any): any
	if type(valor) ~= "table" then
		return valor
	end
	local nova = {}
	for chave, v in valor do
		nova[chave] = copiar(v)
	end
	return nova
end
LojaFalsa.copiar = copiar

function LojaFalsa.novo()
	return setmetatable({ valores = {} :: { [string]: any } }, LojaFalsa)
end

function LojaFalsa:UpdateAsync(chave: string, mudar: (any, any) -> any): any
	local novo = mudar(copiar(self.valores[chave]), nil)
	if novo == nil then
		return nil
	end
	self.valores[chave] = copiar(novo)
	return copiar(novo)
end

return LojaFalsa
