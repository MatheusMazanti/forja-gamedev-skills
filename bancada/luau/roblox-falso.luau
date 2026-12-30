-- Roda Servidor.server.luau inteiro contra serviços falsos do Roblox: entra, compra, sai e fecha o servidor.
-- Não é o Studio: prova a ligação entre os módulos, e não o comportamento do motor.
-- A bancada põe antes deste arquivo: local FONTES = { ["ServerScriptService/Perfis"] = "...", ... }
local falhas = 0
local function confere(caso, certo)
	if not certo then
		falhas += 1
		print("FALHOU: " .. caso)
	end
end

local agora, fila = 1000, {}
local task = {}
function task.wait(s)
	table.insert(fila, { quando = agora + (s or 0), tarefa = coroutine.running() })
	coroutine.yield()
	return s
end
function task.spawn(f, ...)
	local tarefa = coroutine.create(f)
	local certo, erro = coroutine.resume(tarefa, ...)
	assert(certo, erro)
	return tarefa
end
local function correr(segundos)
	local ate = agora + segundos
	while true do
		local qual
		for i, item in fila do
			if item.quando <= ate and (not qual or item.quando < fila[qual].quando) then
				qual = i
			end
		end
		if not qual then
			break
		end
		local item = table.remove(fila, qual)
		agora = item.quando
		local certo, erro = coroutine.resume(item.tarefa)
		assert(certo, erro)
	end
	agora = ate
end
local function sinal()
	local ouvintes = {}
	return {
		Connect = function(_, f)
			table.insert(ouvintes, f)
		end,
		disparar = function(...)
			for _, f in ouvintes do
				task.spawn(f, ...)
			end
		end,
	}
end

local mundo = { valores = {}, foraDoAr = false } -- o DataStore, que sobrevive ao servidor
local function abrirServidor(noStudio, jaDentro) -- jaDentro: o UserId de quem entrou antes de o script rodar
	local modulos, avisos, ambiente, fechamentos = {}, {}, nil, {}
	local function carregar(nome)
		if modulos[nome] == nil then
			local fonte = assert(FONTES[nome], "não achei " .. nome)
			local f = assert(loadstring(fonte, "=" .. nome))
			setfenv(f, ambiente)
			modulos[nome] = { f() }
		end
		return modulos[nome][1]
	end
	local jogadores = { lista = {}, PlayerAdded = sinal(), PlayerRemoving = sinal() }
	function jogadores:GetPlayers()
		return table.clone(self.lista)
	end
	function jogadores:GetPlayerByUserId(id)
		for _, jogador in self.lista do
			if jogador.UserId == id then
				return jogador
			end
		end
		return nil
	end
	local mercado, comprar, n = {}, {}, 0
	local servicos = {
		Players = jogadores,
		MarketplaceService = mercado,
		ReplicatedStorage = { Jogo = { Catalogo = "ReplicatedStorage/Catalogo", Comprar = comprar } },
		RunService = { IsStudio = function() return noStudio == true end },
		HttpService = { GenerateGUID = function() n += 1 return `{agora}-{n}` end },
		DataStoreService = {
			GetDataStore = function()
				local loja = carregar("ServerScriptService/LojaFalsa").novo()
				loja.valores = mundo.valores
				return {
					UpdateAsync = function(_, chave, mudar)
						task.wait(1)
						if mundo.foraDoAr then
							error("503")
						end
						return loja:UpdateAsync(chave, mudar)
					end,
				}
			end,
		},
	}
	ambiente = setmetatable({
		game = {
			GetService = function(_, nome) return assert(servicos[nome], nome) end,
			BindToClose = function(_, f) table.insert(fechamentos, f) end,
		},
		task = task,
		os = { time = function() return math.floor(agora) end, clock = function() return agora end },
		warn = function(texto) table.insert(avisos, texto) end,
		Enum = { ProductPurchaseDecision = { PurchaseGranted = "entregue", NotProcessedYet = "depois" } },
		require = function(caminho)
			return carregar((string.gsub(caminho, "^%./", "ServerScriptService/")))
		end,
	}, { __index = getfenv() })

	local servidor = { avisos = avisos }
	local function novoJogador(id)
		local jogador = { UserId = id, Parent = jogadores, atributos = {} }
		function jogador:SetAttribute(nome, valor) self.atributos[nome] = valor end
		function jogador:Kick(texto) self.expulso = texto servidor.sair(self) end
		table.insert(jogadores.lista, jogador)
		return jogador
	end
	function servidor.entrar(id)
		local jogador = novoJogador(id)
		jogadores.PlayerAdded.disparar(jogador)
		return jogador
	end
	function servidor.sair(jogador)
		table.remove(jogadores.lista, table.find(jogadores.lista, jogador))
		jogador.Parent = nil
		jogadores.PlayerRemoving.disparar(jogador)
	end
	function servidor.recibo(id, compra)
		local resposta = {}
		task.spawn(function()
			resposta[1] = mercado.ProcessReceipt({ PlayerId = id, PurchaseId = compra, ProductId = 123456 })
		end)
		return resposta
	end
	function servidor.comprar(jogador, ...) return comprar.OnServerInvoke(jogador, ...) end
	function servidor.fechar()
		local prontos = 0
		for _, f in fechamentos do
			task.spawn(function() f() prontos += 1 end)
		end
		return function() return prontos == #fechamentos end
	end
	servidor.dentro = jaDentro and novoJogador(jaDentro)
	carregar("ServerScriptService/Servidor.server")
	return servidor
end

local a = abrirServidor()
local ana = a.entrar(1)
local cedo = a.recibo(1, "compra-1")
confere("o recibo que chega antes dos dados espera", cedo[1] == nil)
correr(5)
confere("e é entregue quando eles abrem", cedo[1] == "entregue" and ana.atributos.Moedas == 100)
confere("a loja do jogo atende pelo remote", a.comprar(ana, "pocao", 3) and ana.atributos.Moedas == 25)
confere("a loja recusa NaN", not a.comprar(ana, "pocao", 0 / 0) and ana.atributos.Moedas == 25)
confere("quantidade negativa não devolve moedas", not a.comprar(ana, "pocao", -5) and ana.atributos.Moedas == 25)
a.sair(ana)

local b = abrirServidor()
ana = b.entrar(1)
local repetido = b.recibo(1, "compra-1")
correr(20)
confere("no outro servidor, os dados chegam e o recibo repetido não paga de novo", ana.atributos.Moedas == 25 and repetido[1] == "entregue")

mundo.foraDoAr = true
local semSalvar = b.recibo(1, "compra-2")
correr(60)
confere("com o DataStore fora do ar, a compra fica para depois", semSalvar[1] == "depois")
mundo.foraDoAr = false
local fechou = b.fechar()
correr(25)
confere("o servidor fecha com tudo gravado", fechou() and mundo.valores.Jogador_1.trava == nil and mundo.valores.Jogador_1.dados.moedas == 125)

local c = abrirServidor()
ana = c.entrar(1)
local volta = c.recibo(1, "compra-2")
correr(5)
confere("na volta, a compra confirma sem pagar duas vezes", volta[1] == "entregue" and ana.atributos.Moedas == 125)

mundo.foraDoAr = true
local d = abrirServidor()
local beto = d.entrar(2)
correr(400)
confere("sem os dados, o jogador sai com uma explicação, em vez de começar do zero", beto.expulso ~= nil and mundo.valores.Jogador_2 == nil)

mundo.foraDoAr = false
local e = abrirServidor(false, 3)
correr(5)
confere("quem entrou antes de o script rodar também abre os dados", e.dentro.atributos.Moedas == 0)
mundo.valores.Jogador_3.trava = { dono = "outro servidor", em = agora }
correr(70)
confere("quem perde a trava é tirado do jogo", e.dentro.expulso ~= nil)

local f = abrirServidor(true)
f.entrar(4)
correr(5)
confere("no Studio, o DataStore do jogo publicado não é tocado", mundo.valores.Jogador_4 == nil)

print(if falhas == 0 then "a ligação com os serviços falsos passou" else `{falhas} casos reprovados`)
if falhas > 0 then
	error("a ligação reprovou", 0)
end
