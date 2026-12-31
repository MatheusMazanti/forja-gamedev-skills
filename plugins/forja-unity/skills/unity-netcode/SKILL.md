---
name: unity-netcode
description: Monta multiplayer na Unity com Netcode for GameObjects, com servidor que manda, previsão no cliente, RPC e NetworkVariable no lugar certo e partida por código. Use quando o jogador anda atrasado, os outros teleportam, só o host funciona, "quem entra depois não vê", ou quando pedirem "NGO", "Relay" ou "multiplayer na Unity".
metadata:
  forja-origem: complementar
  forja-verificacao: unity, fonte
---

# Unity: Netcode for GameObjects

O Netcode for GameObjects (NGO) espalha objetos, valores e eventos entre as máquinas com pouco código. Ele não faz tudo: a [própria documentação](https://docs.unity3d.com/Packages/com.unity.netcode.gameobjects@2.14/manual/advanced-topics/client-anticipation.html) avisa que não traz previsão completa com reconciliação, e ele não impede trapaça sozinho. Esta skill cobre essas duas partes e diz quando escolher outra ferramenta.

Os componentes compilam e a lógica de rede foi testada fora da Unity. No editor, o código não foi executado; confirme na sua versão. Menus, opções e nomes foram lidos nas páginas listadas no fim.

## Quando usar

- Dois ou mais jogadores em máquinas diferentes, em um projeto Unity com GameObjects.
- O jogo já tem NGO e o movimento demora, treme ou teleporta.
- Quem renasce volta para onde morreu, os outros ficam presos quando o anfitrião troca de fase, ou a tela congela quando ele sai.

**Não é esta skill:** escolher o modelo de rede ou entender a técnica (`multiplayer-netcode`, que traz os números e um simulador); dois jogadores na mesma tela (`input-handling`).

## Peça assim

> Projeto Unity **[6.7, URP]**, co-op de **[4]** jogadores em **[terceira pessoa]**. Use Netcode for GameObjects com o servidor mandando: o cliente envia só o direcional, prevê o próprio jogador e corrige sem pulo visível; os outros aparecem interpolados com 150 ms de atraso. Baú, dano e prêmio são decididos no servidor. Quem morre renasce em **[3 s]**, longe dos outros. A fase troca para todos juntos. Se o anfitrião sai, os outros voltam ao menu com um aviso. Partida por código de convite com Relay. Teste com 4 jogadores no Multiplayer Play Mode, **[150 ms]** de ping e **[5%]** de perda, e com queda total de 2 s no meio da corrida.

## Qual caminho

| Seu jogo | Caminho |
|---|---|
| Co-op entre amigos que confiam uns nos outros | NGO com `NetworkTransform` em *Authority Mode = Owner*. O movimento não pede código de rede |
| Ação com poucos jogadores e gente desconhecida | NGO, servidor que manda e o `JogadorDeRede` desta skill |
| Cada um simula os próprios objetos, sem servidor | NGO em *distributed authority*, que depende do serviço da Unity. É mais fácil de trapacear |
| Tiro competitivo ou muitos jogadores | Unity Netcode (`com.unity.netcode`): previsão e compensação de atraso já vêm prontas. Na 6.3 ele ainda se chama Netcode for Entities e pede ECS; na 6.7, também aceita GameObjects |
| NGO 3.x na Unity 6.7, com física que precisa de previsão | objeto híbrido: `GhostObject` no mesmo prefab do `NetworkObject`, em vez da previsão à mão |
| Luta de 1 contra 1 | rollback com simulação determinística. O NGO não faz isso |
| Turnos ou cartas | NGO só com RPC e `NetworkVariable`, ou um servidor web |

A própria Unity faz essa divisão: [NGO para menos jogadores e regras mais simples](https://docs.unity.com/en-us/multiplayer/netcode/netcode), [Unity Netcode para jogos competitivos](https://docs.unity.com/en-us/multiplayer/game-types/competitive-games). A linha do rollback é conhecimento da área. Fora da Unity há Mirror, FishNet e Photon: compare antes se o jogo depende de previsão de física.

## Como fazer

1. **Fixe a versão.** Na Unity 6.7, a LTS atual, o NGO é o 3.3, que instala junto os pacotes de Entities. Projeto que está na 6.3 LTS fica no 2.14. O código desta skill usa só nomes que existem nos dois.
2. **Decida quem manda em cada coisa** antes de escrever. No servidor: posição, vida, dano, itens, sorteio, placar. No cliente: entrada, câmera, som e efeito.
3. **Separe estado de evento.** Pergunte: quem entrar no meio da partida precisa saber disso? Se sim, `NetworkVariable`. Se não (explosão, som, emote), RPC. Porta aberta por RPC aparece fechada para quem chega depois.
4. **Diga quem pode chamar cada RPC.** O padrão de `[Rpc]` é *Everyone*, também nos que você pensou "do servidor para os clientes": o servidor repassa o de qualquer um. Use `InvokePermission`:

| RPC | Atributo |
|---|---|
| Dono pede ao servidor | `[Rpc(SendTo.Server, InvokePermission = RpcInvokePermission.Owner)]` |
| Servidor avisa todos | `[Rpc(SendTo.ClientsAndHost, InvokePermission = RpcInvokePermission.Server)]` |
| Qualquer um mexe em objeto do cenário | `[Rpc(SendTo.Server, InvokePermission = RpcInvokePermission.Everyone)]`, e confira tudo dentro |

5. **Mova com a mesma função nos dois lados.** O cliente manda o direcional em dois bytes e anda na hora. O servidor anda com os mesmos bytes e devolve o resultado. O cliente volta ao estado oficial e refaz o que falta. Tudo o que o passo lê (velocidade, tempo de pulo, fôlego) entra no estado, senão a conta diverge.
6. **Tire o `NetworkTransform` do jogador previsto.** Ele reescreve a posição e briga com a previsão. Em caixas, inimigos e portas, ele é a escolha certa.
7. **Esconda a correção.** A posição pula para o lugar certo, e a malha desliza até lá. Em 0,25 s, 95% da diferença some.
8. **Nascer, renascer e trocar de fase são ordens do servidor.** Ele muda o estado oficial, com um jogador por ponto de nascimento, e prende todos até o último carregar a fase. "Morto" e "esperando" também entram no estado.
9. **Trave o controle depois de 0,5 s sem resposta** e avise "sem conexão". Andar às cegas termina em um puxão de muitos metros.
10. **Ligue as máquinas por convite.** Relay evita abrir porta no roteador e esconde o IP dos jogadores. O pacote Multiplayer Services cria a partida, dá o código e liga o NGO.
11. **Teste com rede ruim desde o primeiro dia,** com 4 jogadores na mesma máquina.

## O que nunca confiar ao cliente

| O cliente manda | O servidor confere |
|---|---|
| Direcional | tamanho até 1 (dois bytes nem conseguem guardar `NaN`) |
| Muitos comandos | um segundo de jogo por segundo real, com folga de 0,6 s |
| Silêncio no meio do pulo | passada a folga de 0,6 s, o servidor faz o corpo cair sem ele |
| "Quero abrir", "quero pegar" | distância até o objeto, se ainda está lá, se o jogador está vivo |
| "Atirei nele" | munição, intervalo entre tiros, linha de visão. O dano sai da tabela do servidor |
| O próprio id | ignore. Use `rpcParams.Receive.SenderClientId`, que vem da conexão |
| Preço, prêmio, sorteio, relógio | nunca aceite |

Com um jogador hospedando, o servidor é a máquina dele: isso segura os convidados, não o anfitrião. Contra ele, só servidor dedicado.

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Unity | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |

São onze arquivos: o passo de movimento, a previsão, o servidor, a interpolação, o componente do jogador, a vida com morte e renascer (três), a troca de fase, um baú que mostra `NetworkVariable` com RPC, e a sala com código de convite e queda do anfitrião.

## O que a lógica entrega

Medido nos testes, com cliente e servidor de verdade e uma rede simulada entre eles, a 8 m/s:

| Situação | Resultado |
|---|---|
| 150 ms de ping e 10% de perda, 10 s de vaivém, 10 sorteios | nenhuma correção, controle nunca trava |
| Rede fora do ar por 2 s, correndo | controle trava em 0,5 s; depois que a rede volta, o servidor obedece em 61 ms, sem puxão |
| Cliente que manda 5 vezes mais comandos, 10 s | 84,3 m, contra 79,7 m do honesto |
| Um minuto parado e 5.000 comandos de uma vez | 4,5 m |
| Outro jogador na tela, por quadro de 60 Hz, com 0, 4% e 10% de perda, 20 sorteios | 13 cm sempre; sem interpolação, saltos de 27 cm mesmo sem perda |
| Quem para de mandar comandos a 10 m do chão | cai até o chão em menos de 1,7 s |
| Fase nova com 4 jogadores e 4 pontos, 200 sorteios | nunca dois no mesmo ponto |

Os limites: com 10% de perda, a tela dos outros ainda dá um solavanco a cada 5 minutos, em média (200 minutos simulados). Com 0,1 s de atraso no lugar de 0,15 s, seriam 10 por minuto. Até 350 ms de ping o controle não trava. Com 500 ms, o reenvio de 0,5 s não cobre a ida e a volta, e ele engasga.

## Valores de partida

| Ajuste | Valor | Origem |
|---|---|---|
| *Tick Rate* do `NetworkManager` | 30 | padrão do pacote |
| Passo de física | 0,02 s | padrão da Unity |
| Comandos repetidos por pacote | 25 (0,5 s) | ponto de partida |
| Atraso dos outros jogadores | 0,15 s | medido: 0,05 s do `ServerTime` e 0,1 s do código cobrem três pacotes perdidos seguidos |
| Renascer, e proteção ao nascer | 3 s e 2 s | ponto de partida |
| *Load Scene Time Out* do `NetworkManager` | 60 s | ponto de partida; vem com 120 s |
| Rede de teste no PC | 32 ms, variação de 12 ms, 2% de perda | *Home Broadband* do Network Simulator |
| Rede de teste no celular | 100 ms, variação de 20 ms, 4% de perda | *Mobile 4G* do Network Simulator |

Os atrasos do simulador valem na ida e na volta. A equipe da Unity testou o Boss Room com 100 a 150 ms no PC, 200 a 300 ms no celular e perda de 5% a 10%.

## Verifique

- Abra 4 jogadores no Multiplayer Play Mode, com o Network Simulator em *Mobile 4G*, e jogue 10 minutos. O seu jogador responde na hora, e os outros não teleportam.
- No Network Simulator, dispare um *Lag Spike* de 2.000 ms andando: o controle trava, avisa, e volta em menos de 1 s, sem puxão.
- Entre com o quarto jogador no meio da partida. Portas, baús, vidas e placar aparecem iguais.
- Chame `PedirParaAbrir()` do baú a 20 m de distância, por um botão de teste: ele não abre.
- Mate um convidado no servidor, com `Ferir(100)`. Ele cai, some e volta 3 s depois em outro ponto, nas quatro telas.
- Troque de fase com os quatro andando. Cada um aparece em um ponto da fase nova, e ninguém anda antes do último carregar.
- Feche o jogo do anfitrião no meio. Os outros voltam ao menu com uma mensagem, sem travar, e conseguem abrir outra partida.
- Faça tudo isso como convidado. Quem hospeda não sente atraso nenhum.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/csharp.mjs unity-netcode`.

## Armadilhas

- **Funciona no host e falha no convidado.** O host é servidor e cliente ao mesmo tempo, e esconde quase todo erro. Teste sempre com um convidado separado.
- **`SetDebugSimulatorParameters` não faz mais nada** no NGO 2.x e nem compila no 3.x, embora o manual ainda o mostre. O teste de rede ruim passa porque a rede está boa. Use o Network Simulator, do pacote Multiplayer Tools.
- **`ServerRpc` e `ClientRpc`** são a forma antiga. O tutorial velho ainda usa `RequireOwnership`, que é erro no 3.x.
- **Prever um `Rigidbody` não dá certo com `Physics.Simulate`:** ele avança a cena inteira, e não um objeto só. Use `CharacterController` no jogador e deixe as caixas com o servidor.
- **`clientId` não identifica a pessoa.** Ele muda a cada conexão, e pode ir para outro jogador. Para reconectar, guarde os dados pelo id da conta.
- **Escrever em `transform.position` do jogador previsto** não teleporta: o comando seguinte devolve o jogador ao estado oficial. Mude o estado, no servidor, com `Colocar` ou `Nascer`.
- **Trocar de cena com o `SceneManager` comum** separa os jogadores. Quem troca é o servidor, com `NetworkManager.SceneManager.LoadScene`, e só deu certo se a resposta for `Started`. O jogador atravessa a troca com a posição da fase velha.
- **Fase fora da *Scene List*** devolve `InvalidSceneName`. Com Addressables no mesmo projeto, deixe as fases na lista: só prefabs e arte viram Addressable.
- **Dois `NetworkManager`:** ele sobrevive à troca de cena. Se morar na cena do menu, cada volta cria outro.
- **Jogadores que se empurram** erram a previsão, porque o cliente vê o outro no passado. Ponha todos em uma camada que não colide com ela mesma.
- **Prefab fora da lista do `NetworkManager`** não nasce nos convidados.

## Skills vizinhas

`multiplayer-netcode` explica a técnica e simula a rede. `character-controller` dá o pulo, que precisa entrar no estado. `fixed-timestep` e `game-architecture` são a base. `automated-playtest` roda clientes sem ninguém jogando. `unity-workflow` cuida do projeto.

Fontes, abertas em 30/12/2026: manual do NGO 2.14.0 ([RPC](https://docs.unity3d.com/Packages/com.unity.netcode.gameobjects@2.14/manual/advanced-topics/message-system/rpc.html), [RPC ou NetworkVariable](https://docs.unity3d.com/Packages/com.unity.netcode.gameobjects@2.14/manual/learn/rpcvnetvar.html), [tempo e ticks](https://docs.unity3d.com/Packages/com.unity.netcode.gameobjects@2.14/manual/advanced-topics/networktime-ticks.html), [sessão e reconexão](https://docs.unity3d.com/Packages/com.unity.netcode.gameobjects@2.14/manual/advanced-topics/session-management.html), [rede artificial](https://docs.unity3d.com/Packages/com.unity.netcode.gameobjects@2.14/manual/tutorials/testing/testing_with_artificial_conditions.html), [distributed authority](https://docs.unity3d.com/Packages/com.unity.netcode.gameobjects@2.14/manual/terms-concepts/distributed-authority.html)), [objetos híbridos do 3.x](https://docs.unity3d.com/Packages/com.unity.netcode.gameobjects@3.3/manual/ghostobjects.html), [guia do 2.x para o 3.x](https://docs.unity3d.com/Packages/com.unity.netcode.gameobjects@3.3/manual/upgrade-guide.html), [Network Simulator](https://docs.unity3d.com/Packages/com.unity.multiplayer.tools@2.2/manual/network-simulator.html), [troca de cena](https://docs.unity3d.com/Packages/com.unity.netcode.gameobjects@2.14/manual/basics/scenemanagement/using-networkscenemanager.html), [desligar e desconectar](https://docs.unity3d.com/Packages/com.unity.netcode.gameobjects@2.14/manual/components/core/networkmanager.html) e as versões na [6.7](https://docs.unity.com/en-us/engine/6000.7/manual/packages-list/packages-all/pack-safe/com-unity-netcode-gameobjects) e na [6.3](https://docs.unity.com/en-us/engine/6000.3/manual/packages-list/packages-all/pack-preview/com-unity-netcode-gameobjects). Que o servidor confere `InvokePermission` e repassa o RPC sem ela foi lido no [código do NGO](https://github.com/Unity-Technologies/com.unity.netcode.gameobjects/blob/develop-2.0.0/com.unity.netcode.gameobjects/Runtime/Messaging/Messages/ProxyMessage.cs), no mesmo dia.
