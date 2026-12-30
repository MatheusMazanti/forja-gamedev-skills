---
name: roblox-workflow
description: Orienta jogos de Roblox em Luau, no Studio com MCP ou com Rojo, e traz projeto pronto de remote, DataStore e compra com Robux. Use em projeto Roblox quando o script não roda, o RemoteEvent não chega, o hacker ganha dinheiro, o jogador perde os dados, o jogo trava no celular ou vai ser publicado.
metadata:
  forja-origem: complementar
  forja-verificacao: luau, script, fonte
---

# Roblox workflow

O Roblox já traz servidor, rede, personagem, controles e loja. O que sobra para você é onde o jogo quebra em silêncio: o script no lugar errado, o cliente que mente, o dado que some na troca de servidor, a compra que não entrega e as regras para menores.

**O que rodou aqui, em 30/12/2026:** a lógica do projeto pronto, em 52 testes no Luau 0.751; o script do servidor inteiro, contra serviços falsos do Roblox; a montagem com Rojo 7.8.1; e a conferência de tipos com luau-lsp 1.71.0. **No Studio, nada:** não executado aqui; confirme na sua versão.

## Quando usar

- Projeto com `*.project.json`, `.rbxl`, `.server.luau`, ou Roblox Studio aberto.
- Script que não roda, dado perdido, compra sem entrega, exploit, queda de quadros no celular.

**Não é esta skill:** escolher a engine (`engine-choice`); previsão e rede fora do Roblox (`multiplayer-netcode`); migrar o formato do save (`save-system`); o que vender e por quanto (`monetization-iap`); a lei para menores (`age-rating-compliance`).

## Peça assim

> Projeto Roblox em **[Rojo, na pasta atual]**. Parta de `assets/projeto` da skill `roblox-workflow`. Implemente **[loja de poções com moeda do jogo e um pacote de 100 moedas em Robux]**. Toda regra no servidor, e todo remote passando por `Pedidos.porta`. Não mude `Sessao.luau` sem um teste novo em `testes/rodar.luau`. Rode `conferir_roblox.py`, `luau testes/rodar.luau` e o `luau-lsp analyze`, e mostre as três saídas. No fim, liste o que eu preciso fazer no Studio e no painel, passo a passo, e o que testar com **[2]** jogadores.

## Primeiro, onde o código mora

| O projeto está | Quem manda no código | Como o agente mexe |
|---|---|---|
| só no Studio | o lugar salvo no Roblox | MCP oficial, com o Studio aberto |
| Script Sync (pastas ligadas no Studio, sem `*.project.json`) | o lugar; o disco é espelho | edita o arquivo, com o Studio aberto |
| Rojo (`*.project.json`) | o Git | edita o arquivo; `rojo serve` leva ao Studio |

Terreno, mapa, `MeshPart` e quase todo ajuste de `Workspace` só existem no Studio. O MCP é da própria Roblox e vem dentro do Studio; o antigo `studio-rust-mcp-server` parou. Ligação, comandos e CI: [references/studio-e-arquivos.md](references/studio-e-arquivos.md).

**O mesmo nome de arquivo muda de sentido** entre as ferramentas. A coluna do Script Sync vem da documentação; as do Rojo, de projetos montados aqui com a 7.8.1:

| Arquivo | Script Sync | Rojo, sem ajuste | Rojo, com `"emitLegacyScripts": false` |
|---|---|---|---|
| `x.server.luau` | RunContext Server | RunContext Legacy | RunContext Server |
| `x.client.luau` | RunContext Client | `LocalScript` | RunContext Client |
| `x.local.luau`, `x.legacy.luau` | `LocalScript`, Legacy | `ModuleScript`: nunca roda | `ModuleScript`: nunca roda |

Com `emitLegacyScripts` em `false`, as duas ferramentas concordam. **Em projeto que já roda, mude junto o lugar:** o `x.client.luau` de `StarterPlayerScripts` passaria a rodar duas vezes (o script desta skill acusa). Um `x.meta.json` ao lado pode trocar o RunContext.

## Quem roda onde

| Lugar | Vai para o cliente | O que pôr |
|---|---|---|
| `ServerScriptService` | não | o Script do servidor e os módulos dele |
| `ServerStorage` | não | mapas e modelos para clonar. Script não roda aqui |
| `ReplicatedStorage` | **sim, com o código** | o Script do cliente (RunContext Client), módulos dos dois, remotes |
| `ReplicatedFirst` | sim, antes de tudo | só a tela de carregar |
| `StarterPlayerScripts`, `StarterGui` | sim, em cópia | `LocalScript`. Com RunContext Client, rodam o original e a cópia |

`LocalScript` em `ReplicatedStorage` não roda, e nada avisa. Um Script de cada lado e o resto em módulos: assim há um só lugar onde procurar.

## Não roda? Nesta ordem

O diagnóstico está na janela *Output* (menu **Window**), com o teste rodando. Ela separa cliente de servidor. Pelo MCP, é o `get_console_output`.

1. **Leia a primeira linha vermelha,** e ponha `print("cheguei")` no começo do script. Apareceu? Ele roda: vá para o 5.
2. **Lugar e tipo:** a tabela acima. Script no lugar errado não dá erro nenhum.
3. **`Enabled` desligado,** no painel de propriedades do script.
4. **É `ModuleScript`?** Só roda quando um script o chama com `require`.
5. **"Infinite yield possible" em amarelo:** um `WaitForChild` está parado, e nada abaixo dele roda. O nome está errado, ou o objeto só existe do outro lado.
6. **O remote não chega:** ele precisa nascer no projeto ou no servidor, em `ReplicatedStorage`. O criado por um `LocalScript` só existe naquele cliente. O cliente chama `FireServer`, e o servidor escuta `OnServerEvent`. `FireClient(jogador, ...)` com `OnClientEvent` é a volta.

Para o 2 existe o `conferir_roblox.py`, que lê arquivos. Com o código só no Studio, leve-o ao disco: Script Sync, com cada pasta ligada a um diretório que tenha o nome do serviço (`src/ReplicatedStorage/`), ou `rojo syncback`. Sem isso, faça a mesma leitura pelo MCP, com `search_game_tree` e `script_grep`.

## O projeto pronto

Copie `assets/projeto/` para começar, ou leve módulos soltos para um jogo que já existe.

| Arquivo | Papel |
|---|---|
| [default.project.json](assets/projeto/default.project.json) | árvore do Rojo e o remote `Comprar` |
| [Servidor.server.luau](assets/projeto/src/ServerScriptService/Servidor.server.luau) | liga os módulos ao Roblox e diz o que cada produto entrega |
| [Pedidos.luau](assets/projeto/src/ServerScriptService/Pedidos.luau) | ritmo, tipo e faixa do que o cliente manda |
| [Sessao.luau](assets/projeto/src/ServerScriptService/Sessao.luau), [Perfis.luau](assets/projeto/src/ServerScriptService/Perfis.luau) | trava de sessão; abrir, salvar e fechar os dados |
| [Recibos.luau](assets/projeto/src/ServerScriptService/Recibos.luau) | entrega de Developer Product, uma vez só |
| [Vendas.luau](assets/projeto/src/ServerScriptService/Vendas.luau), [Catalogo.luau](assets/projeto/src/ReplicatedStorage/Catalogo.luau) | loja com a moeda do jogo. No `Catalogo`, troque o ID do produto em Robux |
| [LojaFalsa.luau](assets/projeto/src/ServerScriptService/LojaFalsa.luau) | DataStore de memória, para o Studio e os testes |
| [Cliente.client.luau](assets/projeto/src/ReplicatedStorage/Cliente.client.luau) | exemplo de cliente: `B` compra com moeda, `R` abre a compra em Robux, e a peça aguenta streaming |
| [rodar.luau](assets/projeto/testes/rodar.luau) | os 52 testes, fora do Studio |

```bash
python3 <skill>/scripts/conferir_roblox.py .        # script no lugar errado, compra e dado que se perdem
luau testes/rodar.luau                              # binário em github.com/luau-lang/luau/releases
rojo build -o jogo.rbxl && rojo sourcemap -o sourcemap.json --include-non-scripts
luau-lsp analyze --definitions=globalTypes.d.luau --sourcemap=sourcemap.json src
```

O `luau-lsp` acusa API obsoleta sempre (e aí sai com 0: leia a saída), e **API inventada só em arquivo com `--!strict`**. Sem essa linha, `humanoide:PularAlto()` passa e quebra no meio do jogo. O que só existe no Studio (`workspace.Baus`) também reprova: busque com `FindFirstChild`, `WaitForChild` ou etiqueta. O `globalTypes.d.luau` vem de `raw.githubusercontent.com/JohnnyMorganz/luau-lsp/<versão>/scripts/`.

## Como fazer

1. **Descubra quem manda no código** (tabela acima) antes de editar. No Studio, salve uma versão antes.
2. **Rode [conferir_roblox.py](scripts/conferir_roblox.py)** no que já existe. Em 60 projetos da própria Roblox, em 30/12/2026, ele reprovou dois: um grava dados de jogador sem `BindToClose`, e o outro tem três scripts de servidor em `ReplicatedStorage`, onde não rodam.
3. **Separe a regra do Roblox.** Módulo de regra recebe tabela e devolve tabela: roda no `luau`, em menos de um segundo. O Script só liga eventos.
4. **Todo remote pela mesma porta:** `Pedidos.porta(limite, conferidores, regra)`. O cliente manda intenção ("quero 2 poções"), nunca resultado ("tenho 50 moedas").
5. **Dados com trava de sessão** e gravação a cada 60 s, na saída e no `BindToClose`.
6. **Developer Product por `ProcessReceipt`,** e só responda `PurchaseGranted` depois de gravar.
7. **`StreamingEnabled` desde o primeiro dia.** Ligar depois quebra todo `workspace.Casa.Porta` do cliente.
8. **Jogue com dois clientes e rede ruim** antes de mostrar a alguém.
9. **Publique em um jogo de teste separado.** Dois lugares do mesmo jogo dividem o DataStore.

## O que nunca confiar ao cliente

| O cliente diz | O servidor faz |
|---|---|
| "comprei", "ganhei", "matei" | refaz a conta: preço, saldo, distância, tempo desde a última vez |
| um número | aceita só na forma positiva: `n >= 1 and n <= 99 and n % 1 == 0`. O contrário (`if n < 1 then recusar`) deixa passar NaN |
| um texto | tamanho, `utf8.len`, e `TextService:FilterStringAsync` antes de mostrar a outros |
| um `Instance` | `typeof(x) == "Instance"` e `x:IsDescendantOf(pastaCerta)`: uma tabela imita um objeto |
| "apertei o ProximityPrompt" ou o `ClickDetector` | confere distância e estado de novo: também se dispara de longe |
| onde o personagem está | é dele por padrão: velocidade e teleporte são do cliente |

`RemoteFunction` para o cliente (`InvokeClient`) prende o servidor se ele não responder. Tiro, corrida e luta: veja *server authority*, em [references/cliente-e-servidor.md](references/cliente-e-servidor.md).

## Dados e compras

Quem troca de servidor pode chegar ao novo antes de o antigo gravar. Sem trava, o antigo grava por cima: perda de progresso, ou item duplicado em jogo com troca. Por isso cada entrada põe um identificador próprio na chave, e só quem tem a trava grava.

- **`UpdateAsync`, e não `SetAsync`,** para dado de jogador. A função passada pode rodar várias vezes e não pode esperar.
- **Não abriu? Não deixe jogar** com dados vazios: a próxima gravação apaga o progresso.
- **O jogo já tem jogadores?** Tire um snapshot dos dados e escreva `Sessao.converter` antes de trocar de sistema: não há volta simples. Sem ele, o projeto se recusa a abrir dado que não reconhece, em vez de apagar.
- **Erro não quer dizer que não gravou.** Repetir a gravação precisa ser inofensivo.
- **Sem `ProcessReceipt`, a compra é confirmada sozinha,** e o recibo não volta. `NotProcessedYet` só volta quando o jogador compra de novo ou entra de novo.
- **No Studio, o DataStore é o do jogo publicado.** O projeto usa memória ali, de propósito: ao parar o jogo, os dados somem.

Limites, passes, como devolver o que já se perdeu, exclusão de dados e a alternativa pronta (`ProfileStore`): [references/dados-e-compras.md](references/dados-e-compras.md). Abra antes de mexer em dado ou dinheiro.

## O que o Humanoid já faz

Anda a 16 studs/s, pula, sobe escada, renasce em 5 s, regenera 1% da vida por segundo e já tem câmera, toque, controle e animação. Antes de escrever um personagem, mude `StarterPlayer`.

- **Sem regeneração:** ponha um `Script` vazio chamado `Health` em `StarterCharacterScripts`.
- **Dano:** `TakeDamage` respeita `ForceField`; escrever em `Health`, não.
- **`MoveTo` desiste em 8 s.** Repita a chamada, ou use `PathfindingService` (`recast-navigation` explica a técnica).
- **`SetStateEnabled` não passa** do servidor para o cliente. O personagem do jogador se ajusta no cliente dele.
- **NPC parado não precisa de Humanoid:** `AnimationController` toca a animação e custa menos.

## Laço, espera e conexões

- **`wait`, `spawn` e `delay`** viraram `task.wait`, `task.defer` e `task.delay`.
- **`Heartbeat`** para lógica, com o `dt`. **`PreRender`** só para o que a câmera precisa neste quadro, e só no cliente. `RenderStepped` e `Stepped` foram substituídos por `PreRender` e `PreSimulation`. Regra que depende de passo fixo: `fixed-timestep`.
- **Evento adiado.** Lugar novo vem com `SignalBehavior` em `Deferred`: disparar e ler o resultado na linha seguinte devolve o valor velho. Para escutar uma vez, `:Once()`.
- **Vazamento:** o `Player` e o personagem não se destroem sozinhos quando alguém sai, e as conexões neles ficam. Ligue `Workspace.PlayerCharacterDestroyBehavior`, e limpe em `PlayerRemoving` toda tabela com chave de jogador.

## Celular fraco

Cerca de 65% dos jogadores usam Android, e 60% desses aparelhos têm de 2 a 4 GB de memória ([página da Roblox](https://github.com/Roblox/creator-docs/blob/main/content/en-us/performance-optimization/test-on-hardware.md), aberta em 30/12/2026). O simulador do Studio mostra a tela, e não a memória. Ajustes de streaming, limites e a ordem de ataque: [references/celular-e-streaming.md](references/celular-e-streaming.md).

## Publicar

Jogo novo sai só para quem tem 16 anos ou mais, com idade conferida. Chegar aos menores pede identidade verificada, taxa ou assinatura, questionário completo e 100 partidas de jogadores engajados em 60 dias. Item aleatório pago exige mostrar cada chance e perguntar ao `PolicyService` se aquele jogador pode ver. Conversa entre jogadores só por `TextChatService`. Passos, links e teste com vários jogadores: [references/publicar.md](references/publicar.md).

## Verifique

- `python3 <skill>/scripts/conferir_roblox.py .` sai com 0, e você leu cada `confira:` e cada entrada do cliente que ele lista.
- `luau testes/rodar.luau` diz `52/52`, e `luau-lsp analyze` só mostra linhas `[INFO]` e `[WARN]`, com `--!strict` em todos os arquivos.
- No Studio, com **Server & Clients** e dois jogadores: compre dos dois lados, saia no meio de uma compra, entre de novo. *Output* sem linha vermelha.
- Pela barra de comandos, no cliente: `game.ReplicatedStorage.Jogo.Comprar:InvokeServer("pocao", 0/0)` devolve `false`, e as moedas não mudam.
- No jogo de teste publicado: grave, feche o servidor pelo painel e entre. Os dados estão lá.
- Dez minutos em um celular de 2 a 4 GB: `F9` ou o menu mostra a memória parada, e não subindo.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/luau.mjs roblox-workflow` e `node bancada/scripts.mjs roblox-workflow`.

## Armadilhas

- **Funciona sozinho no Studio e falha publicado.** No Studio a rede é instantânea. Ponha de 50 a 150 ms em cada direção.
- **`WaitForChild` no mapa inteiro.** Com streaming, a peça pode nunca chegar. Use etiqueta e `CollectionService`, como em `Cliente.client.luau`.
- **Segredo em `ReplicatedStorage`.** Todo módulo ali chega ao cliente, inclusive o que ele nunca chama.
- **Modelo da Toolbox com script dentro.** É a porta dos fundos clássica. Leia os scripts antes, e nunca deixe `require(123456)`.
- **`TweenService` no servidor** manda cada quadro para todos e treme. Mande o evento, e anime no cliente.
- **Rojo e artista no mesmo serviço.** O Rojo apaga o que não conhece dentro de `$path`. Deixe a arte em outra pasta, com `$ignoreUnknownInstances`.
- **MCP mexe no lugar aberto,** e nem tudo tem desfazer. Peça a ele `save_place` antes: salva uma versão, e não publica.

## Skills vizinhas

`engine-mcp` trata do risco de dar o editor ao agente. `multiplayer-netcode` explica previsão e atraso. `save-system` ensina versão e migração dos dados. `monetization-iap` desenha a loja, e `age-rating-compliance` traz a lei. `automated-playtest` monta partidas de teste.

Fontes, abertas em 30/12/2026: [lugares dos scripts](https://github.com/Roblox/creator-docs/blob/main/content/en-us/scripting/locations.md), [Output](https://github.com/Roblox/creator-docs/blob/main/content/en-us/studio/output.md), [`WaitForChild`](https://github.com/Roblox/creator-docs/blob/main/content/en-us/reference/engine/classes/Instance.yaml), [`Enabled`](https://github.com/Roblox/creator-docs/blob/main/content/en-us/reference/engine/classes/BaseScript.yaml), [`Humanoid`](https://github.com/Roblox/creator-docs/blob/main/content/en-us/reference/engine/classes/Humanoid.yaml), [agendar código](https://github.com/Roblox/creator-docs/blob/main/content/en-us/scripting/scheduler.md), [eventos adiados](https://github.com/Roblox/creator-docs/blob/main/content/en-us/scripting/events/deferred.md), [`RunService`](https://github.com/Roblox/creator-docs/blob/main/content/en-us/reference/engine/classes/RunService.yaml), [vazamento e desempenho](https://github.com/Roblox/creator-docs/blob/main/content/en-us/performance-optimization/improve.md), [Rojo 7.8.1](https://github.com/rojo-rbx/rojo/releases/tag/v7.8.1) e [luau-lsp 1.71.0](https://github.com/JohnnyMorganz/luau-lsp/releases/tag/1.71.0). O arquivo `content/en-us/X.md` do repositório é a página `create.roblox.com/docs/X`.
