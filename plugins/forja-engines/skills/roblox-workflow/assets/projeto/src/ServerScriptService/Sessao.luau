--!strict
-- A trava de sessão: só um servidor por vez abre os dados de um jogador.
-- Conta pura, sem nada do Roblox. As funções rodam dentro de UpdateAsync, que pode chamá-las várias vezes
-- para a mesma gravação: por isso elas não esperam, não sorteiam e não guardam nada.

export type Trava = { dono: string, em: number }
export type Registro = { dados: any, trava: Trava?, soltoPor: string? }

local Sessao = {}

-- Segundos sem notícia até a trava valer como abandonada. Dois salvamentos podem falhar por inteiro, e o terceiro
-- renova a tempo: precisa ser maior que 3 × (Perfis.INTERVALO + 16 s de tentativas).
Sessao.EXPIRA = 240

-- Seu jogo já gravava de outro jeito? Ponha aqui a função que recebe o valor antigo e devolve os dados no formato novo.
Sessao.converter = nil :: ((antigo: any) -> any)?

-- Abrir: devolve o registro com a nossa trava, ou nil (não grave nada) e o motivo.
function Sessao.abrir(registro: any, dono: string, agora: number, padrao: any): (Registro?, string)
	local trava = type(registro) == "table" and registro.trava
	if trava and trava.dono ~= dono and math.abs(agora - trava.em) < Sessao.EXPIRA then
		return nil, "travada"
	end
	local dados = padrao
	if registro ~= nil then
		dados = type(registro) == "table" and registro.dados or Sessao.converter and Sessao.converter(registro)
		if type(dados) ~= "table" then
			return nil, "formato" -- não é nosso, e gravar por cima apagaria o progresso
		end
		for campo, valor in padrao do -- campo novo, só no primeiro nível: dentro de "itens", o que falta foi gasto
			if dados[campo] == nil then
				dados[campo] = valor
			end
		end
	end
	return { dados = dados, trava = { dono = dono, em = agora } }, "aberta"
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
