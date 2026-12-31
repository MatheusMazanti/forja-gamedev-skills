--!strict
-- Abre, mantém salvos e fecha os dados de cada jogador, com a trava de Sessao.
-- Tudo o que é do Roblox entra por "meios": por isso o teste roda fora do Studio, com relógio e DataStore falsos.
local Sessao = require("./Sessao")

export type Meios = {
	loja: any, -- o DataStore, ou LojaFalsa
	agora: () -> number, -- os.time
	esperar: (segundos: number) -> any, -- task.wait
	disparar: (tarefa: () -> ()) -> any, -- task.spawn
	novoId: () -> string, -- HttpService:GenerateGUID(false)
	sortear: () -> number, -- math.random
	avisar: (texto: string) -> (), -- warn
	aoPerder: (userId: number) -> (), -- outra sessão ficou com os dados: tire o jogador daqui
}
export type Perfil = { userId: number, dono: string, dados: any, aberto: boolean }
-- pendentes: entradas e gravações finais em andamento. O fechamento do servidor espera por elas.
type Estado = { meios: Meios, perfis: { [number]: Perfil }, pendentes: number, encerrando: boolean }

local Perfis = {}
Perfis.__index = Perfis

Perfis.INTERVALO = 60 -- segundos entre salvamentos; dois podem falhar por inteiro antes de a trava vencer
Perfis.TENTATIVAS = 5 -- com espera de 1, 2, 4 e 8 s. Vale durante o jogo: a gravação final insiste até conseguir
Perfis.ESPERA_MAXIMA = 280 -- passa de Sessao.EXPIRA: quem vem de um servidor que caiu consegue entrar

function Perfis.novo(meios: Meios)
	local estado: Estado = { meios = meios, perfis = {}, pendentes = 0, encerrando = false }
	return setmetatable(estado, Perfis)
end

type Aberto = typeof(Perfis.novo({} :: any))

local function chave(userId: number): string
	return "Jogador_" .. userId -- padrão fixo com o UserId: é o que a exclusão automática de dados procura
end

local function recuo(meios: Meios, tentativa: number): number
	return math.min(16, 2 ^ (tentativa - 1)) * (0.5 + meios.sortear() / 2)
end

-- UpdateAsync apaga os UserIds e os metadados da chave, se a função não os devolver.
local function comEtiquetas(registro: any, info: any): (any, any, any)
	return registro, info and info:GetUserIds(), info and info:GetMetadata()
end

-- Grava o que está na memória agora, e não uma cópia antiga: assim, uma tentativa atrasada nunca desfaz a mais nova.
local function gravar(self: Estado, perfil: Perfil, soltar: boolean): boolean
	local meios = self.meios
	local tentativa = 0
	while true do
		tentativa += 1
		if not soltar and not perfil.aberto then
			return false -- a gravação final já começou, e leva estes mesmos dados
		end
		local situacao = ""
		local certo, erro = pcall(function()
			meios.loja:UpdateAsync(chave(perfil.userId), function(registro, info)
				local novo
				novo, situacao = Sessao.salvar(registro, perfil.dono, meios.agora(), perfil.dados, soltar)
				return comEtiquetas(novo, info)
			end)
		end)
		if certo and situacao == "salva" then
			return true
		elseif certo then
			perfil.aberto = false
			meios.avisar(`{chave(perfil.userId)} está com outra sessão: esta não grava mais`)
			if self.perfis[perfil.userId] == perfil then
				self.perfis[perfil.userId] = nil
				meios.aoPerder(perfil.userId)
			end
			return false
		end
		meios.avisar(`gravar {chave(perfil.userId)}, tentativa {tentativa}: {erro}`)
		if not soltar and tentativa >= Perfis.TENTATIVAS then
			return false -- o próximo salvamento tenta de novo. O final não tem próximo: desistir perderia tudo
		end
		meios.esperar(recuo(meios, tentativa))
	end
end

local function abrir(self: Estado, userId: number, padrao: () -> any, aindaAqui: () -> boolean): (Perfil?, string)
	local meios = self.meios
	local dono = meios.novoId() -- um por entrada, e não o JobId: quem sai e volta ao mesmo servidor também espera
	local limite, tentativa = meios.agora() + Perfis.ESPERA_MAXIMA, 0
	while true do
		tentativa += 1
		local situacao = ""
		local certo, registro = pcall(function()
			return meios.loja:UpdateAsync(chave(userId), function(atual, info)
				local novo
				novo, situacao = Sessao.abrir(atual, dono, meios.agora(), padrao())
				return comEtiquetas(novo, info)
			end)
		end)
		local presente = aindaAqui() and not self.encerrando
		if certo and situacao == "aberta" then
			local perfil: Perfil = { userId = userId, dono = dono, dados = registro.dados, aberto = presente }
			if not presente then
				gravar(self, perfil, true)
				return nil, "saiu"
			end
			self.perfis[userId] = perfil
			meios.disparar(function()
				meios.esperar(meios.sortear() * Perfis.INTERVALO) -- espalha os salvamentos do servidor
				while perfil.aberto do
					gravar(self, perfil, false)
					meios.esperar(Perfis.INTERVALO)
				end
			end)
			return perfil, "aberta"
		elseif not presente and (certo or meios.agora() >= limite) then
			return nil, "saiu" -- sem resposta, a trava pode ter ficado: tenta de novo, para soltar
		elseif situacao == "formato" then
			meios.avisar(`{chave(userId)} foi gravada em outro formato: escreva Sessao.converter`)
			return nil, "formato"
		elseif meios.agora() >= limite then
			return nil, if certo then "travada" else "falhou"
		elseif not certo then
			meios.avisar(`abrir {chave(userId)}, tentativa {tentativa}: {registro}`)
		end
		meios.esperar(if certo then 5 else recuo(meios, tentativa))
	end
end

-- Devolve o perfil, ou nil e o motivo: "saiu", "travada", "falhou" ou "formato". Sem perfil, o jogador não joga com dados vazios.
function Perfis.abrir(self: Aberto, userId: number, padrao: () -> any, aindaAqui: () -> boolean): (Perfil?, string)
	self.pendentes += 1
	local perfil, motivo = abrir(self, userId, padrao, aindaAqui)
	self.pendentes -= 1
	return perfil, motivo
end

function Perfis.salvar(self: Aberto, perfil: Perfil): boolean
	return gravar(self, perfil, false)
end

-- O recibo de uma compra pode chegar antes de os dados abrirem.
function Perfis.aguardar(self: Aberto, userId: number, aindaAqui: () -> boolean): Perfil?
	while not self.perfis[userId] and aindaAqui() and not self.encerrando do
		self.meios.esperar(0.5)
	end
	return self.perfis[userId]
end

function Perfis.fechar(self: Aberto, userId: number)
	local perfil = self.perfis[userId]
	if not perfil then
		return
	end
	self.perfis[userId] = nil
	perfil.aberto = false
	self.pendentes += 1
	gravar(self, perfil, true)
	self.pendentes -= 1
end

-- Para o BindToClose, que dá 30 s: grava todos ao mesmo tempo, e espera quem saiu ou estava entrando um instante antes.
function Perfis.fecharTudo(self: Aberto): boolean
	self.encerrando = true
	local quem = {}
	for userId in self.perfis do
		table.insert(quem, userId)
	end
	for _, userId in quem do
		self.meios.disparar(function()
			self:fechar(userId)
		end)
	end
	local limite = self.meios.agora() + 25
	while self.pendentes > 0 and self.meios.agora() < limite do
		self.meios.esperar(0.1)
	end
	return self.pendentes == 0
end

return Perfis
