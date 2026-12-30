--!strict
-- A porta entre o cliente e o servidor: ritmo, quantidade, tipo e faixa, antes de qualquer regra do jogo.
-- As condições dizem o que é aceito. Escritas ao contrário ("recuse se for menor que 1"), deixam passar NaN,
-- porque toda comparação com NaN é falsa.

export type Conferidor = (valor: any) -> boolean
export type Limite = { permitir: (chave: any, agora: number) -> boolean, esquecer: (chave: any) -> () }

local Pedidos = {}

function Pedidos.inteiro(minimo: number, maximo: number): Conferidor
	return function(valor)
		return type(valor) == "number" and valor >= minimo and valor <= maximo and valor % 1 == 0
	end
end

-- utf8.len devolve nil em texto inválido, que o DataStore também recusaria.
function Pedidos.texto(maximo: number): Conferidor
	return function(valor)
		return type(valor) == "string" and #valor <= maximo * 4 and (utf8.len(valor) or math.huge) <= maximo
	end
end

-- Vector3 do Roblox é o "vector" do Luau. A distância de um ponto com NaN também é NaN, e não passa.
function Pedidos.perto(ponto: any, centro: any, alcance: number): boolean
	return type(ponto) == "vector" and vector.magnitude(ponto - centro) <= alcance
end

-- Deixa passar "rajada" pedidos de uma vez, e repõe "porSegundo".
function Pedidos.limite(rajada: number, porSegundo: number): Limite
	local baldes: { [any]: { fichas: number, em: number } } = {}
	return {
		permitir = function(chave, agora)
			local balde = baldes[chave] or { fichas = rajada, em = agora }
			balde.fichas = math.min(rajada, balde.fichas + (agora - balde.em) * porSegundo)
			balde.em = agora
			baldes[chave] = balde
			if balde.fichas < 1 then
				return false
			end
			balde.fichas -= 1
			return true
		end,
		esquecer = function(chave)
			baldes[chave] = nil -- sem isto, a tabela cresce a cada jogador que passa pelo servidor
		end,
	}
end

-- Devolve a função para OnServerEvent ou OnServerInvoke. O primeiro argumento, o jogador, vem do Roblox e é confiável.
function Pedidos.porta(
	limite: Limite,
	conferidores: { Conferidor },
	tratar: (...any) -> ...any
): (any, ...any) -> ...any
	return function(jogador, ...)
		if not limite.permitir(jogador, os.clock()) then
			return false, "devagar"
		end
		if select("#", ...) > #conferidores then
			return false, "pedido inválido"
		end
		for i, conferir in conferidores do
			if not conferir((select(i, ...))) then
				return false, "pedido inválido"
			end
		end
		return tratar(jogador, ...)
	end
end

return Pedidos
