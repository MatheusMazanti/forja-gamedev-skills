--!strict
-- A trava de sessão: só um servidor por vez abre os dados de um jogador.
-- Conta pura, sem nada do Roblox. As funções rodam dentro de UpdateAsync, que pode chamá-las várias vezes
-- para a mesma gravação: por isso elas não esperam, não sorteiam e não guardam nada.

export type Trava = { dono: string, em: number }
export type Registro = { dados: any, trava: Trava?, soltoPor: string? }

local Sessao = {}

-- Segundos sem notícia até a trava valer como abandonada. Precisa ser maior que três intervalos de salvamento.
Sessao.EXPIRA = 200

-- Abrir: devolve o registro com a nossa trava, ou nil (não grave nada) se outra sessão está com os dados.
function Sessao.abrir(registro: Registro?, dono: string, agora: number, padrao: any): (Registro?, string)
	local trava = registro and registro.trava
	if trava and trava.dono ~= dono and math.abs(agora - trava.em) < Sessao.EXPIRA then
		return nil, "travada"
	end
	return { dados = if registro then registro.dados else padrao, trava = { dono = dono, em = agora } }, "aberta"
end

-- Salvar: só grava quem ainda tem a trava. Sem trava também não serve: outra sessão pode ter aberto, gravado e soltado.
function Sessao.salvar(
	registro: Registro?,
	dono: string,
	agora: number,
	dados: any,
	soltar: boolean
): (Registro?, string)
	local trava = registro and registro.trava
	if soltar and registro and not trava and registro.soltoPor == dono then
		return nil, "salva" -- a gravação final já tinha chegado, e só a resposta se perdeu
	end
	if not trava or trava.dono ~= dono then
		return nil, "perdida"
	end
	if soltar then
		return { dados = dados, soltoPor = dono }, "salva"
	end
	return { dados = dados, trava = { dono = dono, em = agora } }, "salva"
end

return Sessao
