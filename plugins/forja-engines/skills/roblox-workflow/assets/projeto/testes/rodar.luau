--!nonstrict
-- Os testes da parte que não depende do Studio. Com o Luau de github.com/luau-lang/luau/releases:
--   luau testes/rodar.luau
-- O relógio, os servidores e o DataStore são falsos: 4 minutos de jogo passam em menos de um segundo.
local LojaFalsa = require("../src/ServerScriptService/LojaFalsa")
local Pedidos = require("../src/ServerScriptService/Pedidos")
local Perfis = require("../src/ServerScriptService/Perfis")
local Recibos = require("../src/ServerScriptService/Recibos")
local Sessao = require("../src/ServerScriptService/Sessao")
local Vendas = require("../src/ServerScriptService/Vendas")

local feitos, falhas = 0, 0
local function confere(caso: string, certo: any)
	feitos += 1
	if not certo then
		falhas += 1
		print("FALHOU: " .. caso)
	end
end

-- Um relógio que só anda quando ninguém mais tem o que fazer.
local agora, fila = 0, {} :: { { quando: number, tarefa: thread } }
local function esperar(segundos: number?)
	table.insert(fila, { quando = agora + (segundos or 0), tarefa = coroutine.running() })
	coroutine.yield()
end
local function disparar(tarefa: () -> ())
	local certo, erro = coroutine.resume(coroutine.create(tarefa))
	assert(certo, erro)
end
local function correr(ate: number)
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
		local item = table.remove(fila, qual) :: any
		agora = item.quando
		local certo, erro = coroutine.resume(item.tarefa)
		assert(certo, erro)
	end
	agora = ate
end

-- Um DataStore com defeito. Cada chamada lê o próximo: "antes" falha sem gravar, "depois" grava e perde a resposta, um número demora.
local function lojaRuim(certa: any, defeitos: { any })
	return {
		UpdateAsync = function(_, chave, mudar)
			local defeito = table.remove(defeitos, 1)
			if type(defeito) == "number" then
				esperar(defeito)
			elseif defeito == "antes" then
				error("503")
			end
			local novo = certa:UpdateAsync(chave, mudar)
			if defeito == "depois" then
				error("sem resposta")
			end
			return novo
		end,
	}
end

local ids, avisos, perdidos = 0, {} :: { string }, {} :: { number }
local function servidor(loja: any)
	return Perfis.novo({
		loja = loja,
		agora = function()
			return agora
		end,
		esperar = esperar,
		disparar = disparar,
		novoId = function()
			ids += 1
			return "sessao-" .. ids
		end,
		sortear = function()
			return 0.5
		end,
		avisar = function(texto)
			table.insert(avisos, texto)
		end,
		aoPerder = function(userId)
			table.insert(perdidos, userId)
		end,
	})
end
local function padrao(): any
	return { moedas = 0, itens = {}, recibos = {} }
end
local function sempre()
	return true
end
local function recomecar()
	agora, fila, avisos, perdidos = 0, {}, {}, {}
	return LojaFalsa.novo()
end

-- Trava ------------------------------------------------------------------
do
	local aberto, situacao = Sessao.abrir(nil, "A", 1000, { moedas = 0 })
	confere("jogador novo começa com os dados padrão", situacao == "aberta" and aberto and aberto.dados.moedas == 0)
	local nada, travada = Sessao.abrir(aberto, "B", 1000 + Sessao.EXPIRA - 1, {})
	confere("outra sessão não abre dados com trava recente", nada == nil and travada == "travada")
	local tomado = Sessao.abrir(aberto, "B", 1000 + Sessao.EXPIRA, {})
	confere(
		"trava abandonada vence, e os dados continuam os mesmos",
		tomado and tomado.dados.moedas == 0 and tomado.trava and tomado.trava.dono == "B"
	)
	local velho = Sessao.abrir({ dados = { moedas = 7 } }, "A", 1, { moedas = 0, gemas = 3 })
	confere(
		"quem jogava antes da atualização ganha o campo novo e mantém os antigos",
		velho and velho.dados.moedas == 7 and velho.dados.gemas == 3
	)
	local solto = Sessao.salvar(tomado, "B", 2000, { moedas = 9 }, true)
	confere(
		"quem perdeu a trava não grava, nem depois que ela foi solta",
		Sessao.salvar(tomado, "A", 1300, {}, false) == nil and Sessao.salvar(solto, "A", 2001, {}, true) == nil
	)
end

-- Servidores -------------------------------------------------------------
do -- sai do servidor A e entra no B enquanto o A ainda grava
	local certa = recomecar()
	local a, b = servidor(lojaRuim(certa, { 0, 12 })), servidor(certa)
	local noA, noB
	disparar(function()
		noA = a:abrir(1, padrao, sempre)
	end)
	correr(1)
	noA.dados.moedas = 70
	disparar(function()
		a:fechar(1)
	end)
	disparar(function()
		noB = b:abrir(1, padrao, sempre)
	end)
	correr(10)
	confere("o servidor novo espera o antigo gravar", noB == nil)
	correr(20)
	confere("a troca rápida de servidor traz a última gravação", noB and noB.dados.moedas == 70)
end
do -- o servidor A cai com o jogador dentro, e volta a dar sinal depois
	local certa = recomecar()
	local a, b = servidor(certa), servidor(certa)
	local noA, noB
	disparar(function()
		noA = a:abrir(1, padrao, sempre)
	end)
	noA.dados.moedas = 50
	correr(31)
	fila = {} -- A congela logo depois do primeiro salvamento
	disparar(function()
		noB = b:abrir(1, padrao, sempre)
	end)
	correr(30 + Sessao.EXPIRA - 5)
	confere("a trava de um servidor que caiu segura até vencer", noB == nil)
	correr(30 + Sessao.EXPIRA + 5)
	confere("depois de vencer, o jogador entra com o último salvamento", noB and noB.dados.moedas == 50)
	noB.dados.moedas = 80
	b:salvar(noB)
	noA.dados.moedas = 1
	confere(
		"o servidor que voltou não grava por cima",
		not a:salvar(noA) and certa.valores.Jogador_1.dados.moedas == 80
	)
	confere("e tira o jogador que ele ainda mostrava", perdidos[1] == 1 and not noA.aberto)
end
do -- a mesma máquina: sai e volta antes da gravação final
	local certa = recomecar()
	local a = servidor(lojaRuim(certa, { 0, 8 }))
	local antes, depois
	disparar(function()
		antes = a:abrir(1, padrao, sempre)
	end)
	correr(1)
	antes.dados.moedas = 33
	disparar(function()
		a:fechar(1)
	end)
	disparar(function()
		depois = a:abrir(1, padrao, sempre)
	end)
	correr(15)
	confere("voltar ao mesmo servidor também espera a gravação final", depois and depois.dados.moedas == 33)
end
do -- a resposta da gravação final se perde
	local certa = recomecar()
	local a = servidor(lojaRuim(certa, { 0, "depois", "antes" }))
	local perfil
	disparar(function()
		perfil = a:abrir(1, padrao, sempre)
	end)
	correr(1)
	perfil.dados.moedas = 5
	disparar(function()
		a:fechar(1)
	end)
	correr(20)
	confere(
		"gravação final com resposta perdida termina certa, com a trava solta",
		a.pendentes == 0
			and #avisos == 2
			and certa.valores.Jogador_1.trava == nil
			and certa.valores.Jogador_1.dados.moedas == 5
	)
end
do -- DataStore fora do ar por um minuto, na saída. O servidor continua com outras pessoas.
	local certa = recomecar()
	local defeitos = table.create(9, "antes") :: { any }
	table.insert(defeitos, 1, 0)
	local a = servidor(lojaRuim(certa, defeitos))
	local perfil
	disparar(function()
		perfil = a:abrir(1, padrao, sempre)
	end)
	correr(1)
	perfil.dados.moedas = 90
	disparar(function()
		a:fechar(1)
	end)
	correr(200)
	confere(
		"queda de um minuto na saída não perde nada, com o servidor vivo",
		#defeitos == 0 and certa.valores.Jogador_1.dados.moedas == 90 and certa.valores.Jogador_1.trava == nil
	)
end
do -- a sessão velha termina de gravar depois que a trava venceu, com a pessoa de volta ao mesmo servidor
	local certa = recomecar()
	local a = servidor(lojaRuim(certa, { 0, Sessao.EXPIRA + 60 }))
	disparar(function()
		a:abrir(1, padrao, sempre)
	end)
	correr(1)
	disparar(function()
		a:fechar(1)
	end)
	local volta
	disparar(function()
		volta = a:abrir(1, padrao, sempre)
	end)
	correr(Sessao.EXPIRA + 70)
	confere(
		"a sessão velha não expulsa a nova do mesmo jogador",
		volta and a.perfis[1] == volta and volta.aberto and #perdidos == 0 and a.pendentes == 0
	)
end
do -- dois salvamentos inteiros falham durante o jogo, com outro servidor à espreita
	local certa = recomecar()
	local defeitos = table.create(2 * Perfis.TENTATIVAS, "antes") :: { any }
	table.insert(defeitos, 1, 0) -- a entrada
	table.insert(defeitos, 1, 0) -- o primeiro salvamento
	local a, b = servidor(lojaRuim(certa, defeitos)), servidor(certa)
	local noA, noB
	disparar(function()
		noA = a:abrir(1, padrao, sempre)
	end)
	correr(1)
	disparar(function()
		noB = b:abrir(1, padrao, sempre)
	end)
	correr(40)
	noA.dados.moedas = 40
	correr(Sessao.EXPIRA + 20)
	confere(
		"dois salvamentos podem falhar sem a trava vencer, e o terceiro grava",
		#defeitos == 0 and noB == nil and certa.valores.Jogador_1.dados.moedas == 40
	)
	confere(
		"a trava aguenta o pior sorteio",
		Sessao.EXPIRA > 3 * (Perfis.INTERVALO + 16) and Perfis.ESPERA_MAXIMA > Sessao.EXPIRA
	)
	defeitos[1], defeitos[2], defeitos[3], defeitos[4] = "antes", "antes", "antes", "antes"
	local gravou
	disparar(function()
		gravou = a:salvar(noA)
	end)
	correr(Sessao.EXPIRA + 50)
	confere("quatro falhas seguidas não derrubam a gravação de uma compra", gravou)
end
do -- o servidor fecha com alguém na tela de carregar
	local certa = recomecar()
	local a, soltou = servidor(lojaRuim(certa, { 3 })), false
	disparar(function()
		a:abrir(1, padrao, sempre)
	end)
	correr(1)
	disparar(function()
		a:fecharTudo()
		soltou = certa.valores.Jogador_1 ~= nil and certa.valores.Jogador_1.trava == nil
	end)
	correr(30)
	confere("ao fechar, espera também quem ainda está abrindo, e solta a trava", soltou)
end
do -- o servidor fecha com o DataStore fora do ar: não há o que salvar, e o motor derruba tudo em 30 s
	local a = servidor(lojaRuim(recomecar(), table.create(1000, "antes")))
	a.perfis[1] = { userId = 1, dono = "x", dados = padrao(), aberto = true }
	local acabou
	disparar(function()
		acabou = { a:fecharTudo(), agora }
	end)
	correr(60)
	confere("sem DataStore, o fechamento desiste antes dos 30 s", acabou and acabou[1] == false and acabou[2] < 30)
end
do -- o jogo guardava UserIds e metadados na chave
	local certa, inteiras = recomecar(), 0
	local info = {
		GetUserIds = function()
			return { 1 }
		end,
		GetMetadata = function()
			return { regiao = "br" }
		end,
	}
	local a = servidor({
		UpdateAsync = function(_, chave, mudar)
			return certa:UpdateAsync(chave, function(atual)
				local novo, ids, meta = mudar(atual, info)
				inteiras += if ids and ids[1] == 1 and meta and meta.regiao == "br" then 1 else 0
				return novo
			end)
		end,
	})
	disparar(function()
		a:abrir(1, padrao, sempre)
	end)
	a:fechar(1)
	confere("abrir e gravar devolvem os UserIds e os metadados da chave", inteiras == 2)
end
do -- DataStore fora do ar na entrada
	local certa = recomecar()
	certa.valores.Jogador_1 = { dados = { moedas = 900 } }
	local defeitos = table.create(100, "antes")
	local a = servidor(lojaRuim(certa, defeitos))
	local perfil, motivo
	disparar(function()
		perfil, motivo = a:abrir(1, padrao, sempre)
	end)
	correr(1000)
	confere(
		"sem DataStore, ninguém joga com dados vazios nem grava por cima",
		perfil == nil and motivo == "falhou" and certa.valores.Jogador_1.dados.moedas == 900
	)
end
do -- o jogo já gravava só o número de moedas
	local certa = recomecar()
	certa.valores.Jogador_1 = 640
	local a = servidor(certa)
	local perfil, motivo
	disparar(function()
		perfil, motivo = a:abrir(1, padrao, sempre)
	end)
	confere(
		"dado em formato desconhecido não é apagado",
		perfil == nil and motivo == "formato" and certa.valores.Jogador_1 == 640
	)
	Sessao.converter = function(antigo)
		return { moedas = antigo }
	end
	disparar(function()
		perfil = a:abrir(1, padrao, sempre)
	end)
	Sessao.converter = nil
	confere(
		"com a conversão, o progresso antigo entra completo",
		perfil and perfil.dados.moedas == 640 and #perfil.dados.recibos == 0
	)
end
do -- desiste durante a tela de carregar
	local certa = recomecar()
	local a, aqui = servidor(lojaRuim(certa, { 3 })), true
	local perfil, motivo
	disparar(function()
		perfil, motivo = a:abrir(1, padrao, function()
			return aqui
		end)
	end)
	aqui = false
	correr(10)
	confere(
		"quem sai enquanto carrega não deixa a trava para trás",
		perfil == nil and motivo == "saiu" and certa.valores.Jogador_1.trava == nil
	)
end
do -- a trava foi escrita, a resposta se perdeu, e a pessoa já tinha saído
	local certa = recomecar()
	local a = servidor(lojaRuim(certa, { "depois" }))
	local perfil, motivo
	disparar(function()
		perfil, motivo = a:abrir(1, padrao, function()
			return false
		end)
	end)
	correr(10)
	confere(
		"resposta perdida de quem já saiu também solta a trava",
		perfil == nil and motivo == "saiu" and certa.valores.Jogador_1.trava == nil
	)
end
do -- o servidor fecha com 30 jogadores, e um deles saiu um instante antes
	local certa = recomecar()
	local a = servidor(lojaRuim(certa, table.create(1000, 2)))
	for userId = 1, 30 do
		disparar(function()
			a:abrir(userId, padrao, sempre)
		end)
	end
	correr(3)
	for userId, perfil in a.perfis do
		perfil.dados.moedas = userId
	end
	local acabou, quando = false, 0
	disparar(function()
		a:fechar(30)
	end)
	disparar(function()
		acabou, quando = a:fecharTudo(), agora
	end)
	correr(60)
	local salvos = 0
	for userId = 1, 30 do
		local registro = certa.valores["Jogador_" .. userId]
		salvos += if registro.dados.moedas == userId and registro.trava == nil then 1 else 0
	end
	confere("ao fechar, os 30 são gravados juntos, dentro dos 30 s", acabou and salvos == 30 and quando - 3 < 5)
end

-- Recibos ----------------------------------------------------------------
do
	recomecar()
	local dados, grava = padrao(), true
	local entregas = {
		[7] = function(d: any)
			d.moedas += 100
		end,
		[8] = function(d: any)
			d.moedas -= 40
			error("faltou o item")
		end,
	}
	local function chega(id: string, produto: number)
		return Recibos.processar(dados, { PurchaseId = id, ProductId = produto }, entregas, function()
			return grava
		end, function(texto)
			table.insert(avisos, texto)
		end)
	end
	confere("a compra entrega e confirma", chega("a", 7) and dados.moedas == 100)
	confere("o mesmo recibo duas vezes entrega uma", chega("a", 7) and dados.moedas == 100)
	grava = false
	confere("sem gravar, a compra não é confirmada", not chega("b", 7) and dados.moedas == 200)
	grava = true
	confere("quando ela volta, confirma sem entregar de novo", chega("b", 7) and dados.moedas == 200)
	confere(
		"produto sem entrega fica pendente, com aviso",
		not chega("c", 99) and #avisos == 1 and not table.find(dados.recibos, "c")
	)
	confere(
		"entrega que quebra no meio não deixa rastro",
		not chega("d", 8) and dados.moedas == 200 and #dados.recibos == 2
	)
	for i = 1, Recibos.GUARDAR + 5 do
		chega("n" .. i, 7)
	end
	confere("a lista de recibos não cresce para sempre", #dados.recibos == Recibos.GUARDAR)
	local antes = dados.moedas
	confere(
		"com a lista cheia, quem sai é o recibo mais velho, e o último não paga de novo",
		chega("n" .. (Recibos.GUARDAR + 5), 7) and dados.moedas == antes
	)
end

-- Pedidos ----------------------------------------------------------------
do
	local quantos, nome = Pedidos.inteiro(1, 99), Pedidos.texto(5)
	local nan = 0 / 0
	confere("quantidade normal passa", quantos(1) and quantos(99))
	confere("NaN não passa", not quantos(nan))
	confere(
		"infinito, negativo, fração, texto e tabela não passam",
		not (quantos(math.huge) or quantos(-1) or quantos(1.5) or quantos("3") or quantos({}))
	)
	confere(
		"texto com acento conta letras, e não bytes",
		nome("poção") and not nome("poções") and not nome(string.rep("a", 1e6))
	)
	confere("texto que o DataStore recusaria não passa", not nome("\255\254"))
	local aqui = vector.create(0, 0, 0)
	confere(
		"longe demais não passa",
		Pedidos.perto(vector.create(3, 0, 4), aqui, 5) and not Pedidos.perto(vector.create(3, 1, 4), aqui, 5)
	)
	confere(
		"ponto com NaN não passa por perto",
		not Pedidos.perto(vector.create(nan, 0, 0), aqui, 5) and not Pedidos.perto({ X = 0 }, aqui, 5)
	)

	local ritmo = Pedidos.limite(3, 1)
	local passaram = 0
	for _ = 1, 500 do
		passaram += if ritmo.permitir("eu", 10) then 1 else 0
	end
	confere("de 500 pedidos no mesmo instante, passam 3", passaram == 3)
	confere(
		"um segundo repõe um pedido, e só para quem gastou",
		ritmo.permitir("eu", 11) and not ritmo.permitir("eu", 11) and ritmo.permitir("outro", 11)
	)
	confere(
		"parado uma hora, não acumula mais que a rajada",
		ritmo.permitir("eu", 3600)
			and ritmo.permitir("eu", 3600)
			and ritmo.permitir("eu", 3600)
			and not ritmo.permitir("eu", 3600)
	)

	local chamadas = 0
	local porta = Pedidos.porta(Pedidos.limite(100, 1), { nome, quantos }, function(_, _, quantidade)
		chamadas += quantidade
		return true
	end)
	confere("a porta entrega o pedido certo à regra", porta("eu", "pocao", 2) and chamadas == 2)
	confere(
		"a porta barra argumento errado, faltando ou sobrando",
		not (porta("eu", "pocao", nan) or porta("eu", "pocao") or porta("eu", "pocao", 1, "extra")) and chamadas == 2
	)
	local estreita = Pedidos.porta(Pedidos.limite(1, 1), {}, sempre)
	local primeiro, segundo, motivo = estreita("eu"), estreita("eu")
	confere(
		"a porta segura quem pede rápido demais, e só essa pessoa",
		primeiro and segundo == false and motivo == "devagar" and estreita("outro")
	)
end

-- Loja -------------------------------------------------------------------
do
	local catalogo = { pocao = { nome = "Poção", preco = 25 } }
	local dados = padrao()
	dados.moedas = 60
	confere(
		"compra com o preço do servidor",
		Vendas.comprar(dados, catalogo, "pocao", 2) and dados.moedas == 10 and dados.itens.pocao == 2
	)
	confere(
		"sem saldo, nada muda",
		not Vendas.comprar(dados, catalogo, "pocao", 1) and dados.moedas == 10 and dados.itens.pocao == 2
	)
	confere("item que não existe não derruba o servidor", not Vendas.comprar(dados, catalogo, "__index", 1))
	local passou = false
	for _, quantidade in { -99, 0, 0.001, 1.5, 0 / 0, math.huge } do
		passou = Vendas.comprar(dados, catalogo, "pocao", quantidade) or passou
	end
	confere(
		"quantidade negativa ou quebrada não vira moeda, nem sem a porta",
		not passou and dados.moedas == 10 and dados.itens.pocao == 2
	)
end

print(`{feitos - falhas}/{feitos} testes de Luau passaram`)
if falhas > 0 then
	error("há testes reprovados", 0)
end
