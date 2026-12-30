--!strict
-- O único Script do servidor: liga os módulos ao Roblox. Regra de jogo não mora aqui.
local DataStoreService = game:GetService("DataStoreService")
local HttpService = game:GetService("HttpService")
local MarketplaceService = game:GetService("MarketplaceService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Catalogo = require(ReplicatedStorage.Jogo.Catalogo)
local LojaFalsa = require("./LojaFalsa")
local Pedidos = require("./Pedidos")
local Perfis = require("./Perfis")
local Recibos = require("./Recibos")
local Vendas = require("./Vendas")

-- ID do Developer Product → o que ele entrega. Troque os números pelos do seu painel.
local ENTREGAS: { [number]: Recibos.Entrega } = {
	[123456] = function(dados)
		dados.moedas += 100
	end,
}

local function novoJogador(): any
	return { versao = 1, moedas = 0, itens = {}, recibos = {} }
end

local perfis = Perfis.novo({
	-- No Studio, memória: o DataStore de lá é o mesmo do jogo publicado.
	loja = if RunService:IsStudio() then LojaFalsa.novo() else DataStoreService:GetDataStore("Jogadores"),
	agora = function()
		return os.time()
	end,
	esperar = task.wait,
	disparar = task.spawn,
	novoId = function()
		return HttpService:GenerateGUID(false)
	end,
	sortear = function()
		return math.random()
	end,
	avisar = warn,
	aoPerder = function(userId)
		local jogador = Players:GetPlayerByUserId(userId)
		if jogador then
			jogador:Kick("Seus dados foram abertos em outro servidor. Entre de novo.")
		end
	end,
})

local function mostrar(jogador: Player, dados: any)
	jogador:SetAttribute("Moedas", dados.moedas)
end

-- Antes de qualquer espera: compra sem este retorno é confirmada sozinha, e o recibo não volta.
MarketplaceService.ProcessReceipt = function(recibo)
	local jogador = Players:GetPlayerByUserId(recibo.PlayerId)
	local perfil = jogador and perfis:aguardar(recibo.PlayerId, function()
		return jogador.Parent == Players
	end)
	if jogador and perfil then
		local entregue = Recibos.processar(perfil.dados, recibo, ENTREGAS, function()
			return perfis:salvar(perfil)
		end, warn)
		mostrar(jogador, perfil.dados)
		if entregue then
			return Enum.ProductPurchaseDecision.PurchaseGranted
		end
	end
	return Enum.ProductPurchaseDecision.NotProcessedYet
end

local ritmo = Pedidos.limite(5, 1)
ReplicatedStorage.Jogo.Comprar.OnServerInvoke = Pedidos.porta(
	ritmo,
	{ Pedidos.texto(40), Pedidos.inteiro(1, 99) },
	function(jogador, id, quantidade)
		local perfil = perfis.perfis[jogador.UserId]
		if not perfil then
			return false, "dados ainda abrindo"
		end
		local certo, texto = Vendas.comprar(perfil.dados, Catalogo, id, quantidade)
		mostrar(jogador, perfil.dados)
		return certo, texto
	end
)

local function entrou(jogador: Player)
	local perfil, motivo = perfis:abrir(jogador.UserId, novoJogador, function()
		return jogador.Parent == Players
	end)
	if perfil then
		mostrar(jogador, perfil.dados)
	elseif motivo ~= "saiu" then
		jogador:Kick("Não consegui abrir seus dados, e jogar assim apagaria seu progresso. Tente em alguns minutos.")
	end
end

Players.PlayerAdded:Connect(entrou)
for _, jogador in Players:GetPlayers() do -- quem entrou antes da linha de cima
	task.spawn(entrou, jogador)
end
Players.PlayerRemoving:Connect(function(jogador)
	ritmo.esquecer(jogador)
	perfis:fechar(jogador.UserId)
end)
game:BindToClose(function()
	perfis:fecharTudo()
end)
