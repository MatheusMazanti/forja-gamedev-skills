# Cliente e servidor

O que precisa do Studio não foi executado aqui; confirme na sua versão. `Pedidos.luau` e `Vendas.luau` passaram nos testes de `testes/rodar.luau`.

## A porta única

Toda entrada do cliente passa por quatro perguntas, nesta ordem, da mais barata à mais cara:

1. **Ritmo:** quantos pedidos este jogador já fez? `Pedidos.limite(5, 1)` aceita 5 de uma vez e repõe 1 por segundo.
2. **Forma:** número certo de argumentos, tipo, faixa, tamanho.
3. **Permissão:** ele está vivo, perto, na equipe certa, com a chave?
4. **Regra:** o servidor faz a conta com os números dele.

`Pedidos.porta` cuida das duas primeiras e entrega as outras à sua função:

```luau
local ritmo = Pedidos.limite(5, 1)
abrirBau.OnServerEvent:Connect(Pedidos.porta(ritmo, { Pedidos.texto(40) }, function(jogador, id)
	local baus = workspace:FindFirstChild("Baus") -- o mapa mora no Studio: workspace.Baus reprova no luau-lsp
	local bau = baus and baus:FindFirstChild(id)
	local raiz = jogador.Character and jogador.Character.PrimaryPart
	if bau and bau:IsA("Model") and raiz and Pedidos.perto(raiz.Position, bau:GetPivot().Position, 12) then
		abrir(jogador, bau) -- sorteia e grava no servidor
	end
end))
Players.PlayerRemoving:Connect(ritmo.esquecer) -- senão a tabela cresce para sempre
```

- **Recuse em silêncio,** ou com um texto curto. Expulsar por um pedido estranho pune conexão ruim. Registre, some suspeitas e só então aja.
- **Um limite por assunto.** Atirar pode ser 10 por segundo; comprar, 1.
- **Tamanho primeiro.** `utf8.len`, `string.split` e `JSONEncode` custam conforme o texto cresce, e `#texto` não: um pedido de vários megabytes para o servidor antes de chegar à sua regra.
- **Tabela do cliente:** monte outra, só com os campos que você espera, já conferidos. Nunca grave a dele: chave NaN, texto inválido ou `Instance` no meio faz o DataStore recusar o perfil inteiro.
- **Repassar a todos também é entrada.** `FireAllClients` com a posição que um cliente mandou dá a ele o alto-falante do servidor.

## Qual remote

| | Garante chegada e ordem | Use para |
|---|---|---|
| `RemoteEvent` | sim | compra, golpe, abrir porta |
| `UnreliableRemoteEvent` | não; acima de 1.000 bytes, some | posição de mira, efeito, o que o próximo pacote corrige |
| `RemoteFunction`, do cliente ao servidor | sim, e o cliente espera a resposta | loja, consulta |
| `RemoteFunction`, do servidor ao cliente | não use | sem resposta, a thread do servidor espera para sempre |

- **Limite do motor:** cerca de 500 por segundo por cliente, somando todos os remotes do mesmo tipo. Acima disso, `RemoteEvent` atrasa e o não confiável some.
- **A ordem é a de começo.** Se o tratamento espera, o pedido seguinte começa antes de o primeiro acabar. Duas compras ao mesmo tempo gastam o mesmo saldo, se houver espera entre conferir e descontar. `Vendas.comprar` não espera, e por isso não tem esse defeito.
- **Tabela perde a metatabela** na viagem, e índice misto (número e texto) perde uma parte.
- **O número de moedas vai por atributo** (`jogador:SetAttribute`), que se replica sozinho. Remote é para o que aconteceu, e não para o que é.

## ProximityPrompt, ClickDetector e peça solta

São entradas do cliente também. O servidor só mede a distância em `ProximityPrompt.Triggered`; em `PromptButtonHoldBegan`, `TriggerEnded` e em todo o `ClickDetector`, não mede nada. Confira distância, estado e tempo você mesmo.

Peça sem `Anchored` perto de um jogador passa a ser simulada por ele: ele a move, arremessa e decide se `Touched` dispara. Baú, porta e objetivo ficam ancorados. O que precisa ficar solto e valer ponto leva `peca:SetNetworkOwner(nil)`, no servidor.

## Personagem, tiro e corrida

Por padrão o personagem é do cliente: `WalkSpeed`, voo e teleporte estão na mão dele, e `WalkSpeed = 0` não prende ninguém. Duas saídas:

- **Jogo casual:** meça no servidor o caminho andado por segundo, na horizontal, com folga, e devolva quem passou. Desligue a conta em teleporte e em queda.
- **Jogo competitivo:** *server authority*, em que o cliente manda só botões, prevê, e o servidor corrige. `Workspace.AuthorityMode` em `Server` liga também `NextGenerationReplication`, `PlayerScriptsUseInputActionSystem`, `SignalBehavior` em `Deferred`, `UseFixedSimulation` e `StreamingEnabled`. A simulação vai em `RunService:BindToSimulation`, igual nos dois lados, com entrada por `InputAction`. `Tool` ainda não funciona bem ali. Uma página da documentação já a ensina como pronta, e a de segurança ainda a chama de beta: confira o estado antes de apostar o jogo nela.

**Tiro sem server authority:** o cliente manda origem, direção e alvo. O servidor confere cadência, munição, se a origem está perto do personagem, se o alvo está perto de onde o cliente diz, se não há parede fixa no meio e se o alvo está vivo e é inimigo.

Fontes, abertas em 30/12/2026: [remotes](https://github.com/Roblox/creator-docs/blob/main/content/en-us/scripting/events/remote.md), [limite de `UnreliableRemoteEvent`](https://github.com/Roblox/creator-docs/blob/main/content/en-us/reference/engine/classes/UnreliableRemoteEvent.yaml), [fronteira entre cliente e servidor](https://github.com/Roblox/creator-docs/blob/main/content/en-us/scripting/security/client-server-boundary.md), [dono da física](https://github.com/Roblox/creator-docs/blob/main/content/en-us/scripting/security/network-ownership.md) e [server authority](https://github.com/Roblox/creator-docs/blob/main/content/en-us/projects/server-authority/index.md).
