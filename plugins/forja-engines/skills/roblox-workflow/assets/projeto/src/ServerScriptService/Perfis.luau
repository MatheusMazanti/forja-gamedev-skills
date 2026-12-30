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
type Estado = { meios: Meios, perfis: { [number]: Perfil }, fechando: number, encerrando: boolean }

local Perfis = {}
Perfis.__index = Perfis

Perfis.INTERVALO = 60 -- segundos entre salvamentos; três falhas seguidas ainda cabem em Sessao.EXPIRA
Perfis.TENTATIVAS = 5 -- com espera de 1, 2, 4 e 8 s, terminam dentro dos 30 s do BindToClose
Perfis.ESPERA_MAXIMA = 240 -- passa de Sessao.EXPIRA: quem vem de um servidor que caiu consegue entrar

function Perfis.novo(meios: Meios)
	local estado: Estado = { meios = meios, perfis = {}, fechando = 0, encerrando = false }
	return setmetatable(estado, Perfis)
end

type Aberto = typeof(Perfis.novo({} :: any))

local function chave(userId: number): string
	return "Jogador_" .. userId -- padrão fixo com o UserId: é o que a exclusão automática de dados procura
end

local function recuo(meios: Meios, tentativa: number): number
	return math.min(16, 2 ^ (tentativa - 1)) * (0.5 + meios.sortear() / 2)
end

-- Grava o que está na memória agora, e não uma cópia antiga: assim, uma tentativa atrasada nunca desfaz a mais nova.
local function gravar(self: Estado, perfil: Perfil, soltar: boolean): boolean
	local meios = self.meios
	for tentativa = 1, Perfis.TENTATIVAS do
		if not soltar and not perfil.aberto then
			return false -- a gravação final já começou, e leva estes mesmos dados
		end
		local situacao = ""
		local certo, erro = pcall(function()
			meios.loja:UpdateAsync(chave(perfil.userId), function(registro)
				local novo
				novo, situacao = Sessao.salvar(registro, perfil.dono, meios.agora(), perfil.dados, soltar)
				return novo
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
		if tentativa < Perfis.TENTATIVAS then
			meios.esperar(recuo(meios, tentativa))
		end
	end
	return false
end

-- Devolve o perfil, ou nil e o motivo: "saiu", "travada", "falhou" ou "formato". Sem perfil, o jogador não joga com dados vazios.
function Perfis.abrir(self: Aberto, userId: number, padrao: () -> any, aindaAqui: () -> boolean): (Perfil?, string)
	local meios = self.meios
	local dono = meios.novoId() -- um por entrada, e não o JobId: quem sai e volta ao mesmo servidor também espera
	local limite, tentativa = meios.agora() + Perfis.ESPERA_MAXIMA, 0
	while true do
		tentativa += 1
		local situacao = ""
		local certo, registro = pcall(function()
			return meios.loja:UpdateAsync(chave(userId), function(atual)
				local novo
				novo, situacao = Sessao.abrir(atual, dono, meios.agora(), padrao())
				return novo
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
		elseif not presente then
			return nil, "saiu"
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
	self.fechando += 1
	gravar(self, perfil, true)
	self.fechando -= 1
end

-- Para o BindToClose: grava todos ao mesmo tempo e espera também quem saiu um instante antes.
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
	while self.fechando > 0 and self.meios.agora() < limite do
		self.meios.esperar(0.1)
	end
	return self.fechando == 0
end

return Perfis
