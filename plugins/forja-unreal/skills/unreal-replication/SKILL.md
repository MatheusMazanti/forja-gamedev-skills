---
name: unreal-replication
description: Monta partida em rede na Unreal, com variável replicada, RPC, morte e renascer, Fast Array, salas e troca de fase. Use quando o RPC não chega, o OnRep não roda, só o host funciona, quem entra depois vê a porta fechada, ou quando pedirem "multiplayer na Unreal" ou "servidor dedicado".
metadata:
  forja-origem: complementar
  forja-verificacao: unreal, fonte
---

# Unreal: replicação

Na Unreal, o mesmo jogo roda em várias máquinas ao mesmo tempo, com objetos de mesmo nome que não são o mesmo objeto. Quase todo erro de multiplayer é não saber em qual máquina uma linha está rodando. Esta skill diz quem existe em cada uma, por onde a informação passa e o que o servidor precisa conferir, com quatro exemplos completos: vida e morte, porta, tiro e bolsa.

O C++ compila e a lógica foi testada fora da engine. No editor, não foi executado aqui; confirme na sua versão. Escrito para a 5.9.

## Quando usar

- Dois ou mais jogadores em máquinas diferentes, em um projeto Unreal.
- Funciona para quem hospeda e não funciona para quem entra.
- Um RPC some sem erro, ou uma variável muda só em uma tela.
- Quem chega no meio da partida vê portas fechadas, vidas cheias e placar zerado.
- Os jogadores se desconectam quando a fase troca, ou não conseguem abrir uma segunda sala.

**Não é esta skill:** escolher o modelo de rede, ou acertar tiro em alvo que corre (`multiplayer-netcode`); pulo, corrida e esquiva que voltam atrás, ou dois jogadores na mesma tela (`unreal-character-input`); gravar a partida (`unreal-savegame`).

## Peça assim

> Projeto Unreal **[5.9]**, C++, módulo **[SeuJogo]**, partida de **[4]** jogadores com **[um deles hospedando]**. O servidor decide vida, dano, itens e placar. Quem morre renasce em **[3 s]** em outro ponto, e bolsa e placar sobrevivem. Portas aparecem abertas para quem entra depois. Tiro por RPC, com cadência, origem e ângulo conferidos no servidor. Bolsa em Fast Array, só para o dono. Salas por **[Steam]** e troca de fase sem desconectar. Teste com 3 janelas em *Play As Client*, 100 ms e 5% de perda, e entrando com a quarta no meio.

## Quem existe em cada máquina

| Classe | Servidor | Na máquina do dono | Nas outras | Guarde nela |
|---|---|---|---|---|
| `AGameModeBase` | sim | não | não | regras, nascer, fim da partida |
| `AGameStateBase` | sim | sim | sim | cronômetro, fase da partida, placar do time |
| `APlayerState` | um por jogador | sim | sim | nome, placar, bolsa: o que sobrevive à morte |
| `APlayerController` | um por jogador | só o seu | **não** | entrada, menu, pedidos ao servidor |
| `APawn`, `ACharacter` | sim | sim | sim, se estiver perto | vida, arma: o que morre junto |
| Widget, HUD | não | sim | não | só mostra; nunca decide |

`HasAuthority()` é verdadeiro no servidor e em qualquer ator que **não** é replicado, mesmo no cliente. `IsLocallyControlled()` diz se é o corpo de quem está nesta máquina. Quem hospeda responde sim às duas.

O papel completo vem de `GetLocalRole()`: `ROLE_Authority` no servidor, `ROLE_AutonomousProxy` no seu corpo, `ROLE_SimulatedProxy` no corpo dos outros.

## Variável ou RPC

Pergunte: **quem entrar agora precisa saber disso?**

| Sim: variável replicada | Não: RPC |
|---|---|
| porta aberta, vida, placar, item no chão | explosão, som, "fulano matou sicrano" |
| chega a quem entra depois, e a quem se aproxima | quem não estava, ou estava longe, perde |
| só o último valor: 100 → 50 → 100 no mesmo intervalo não aparece | cada chamada, se for `Reliable` |

`OnRep` é a função que a engine chama **no cliente** quando o valor chega. Três regras:

1. **No servidor ela não roda.** Depois de mudar a variável, chame a função você mesmo. É por isso que a barra de vida de quem hospeda fica parada. No Blueprint é diferente: o nó *Set* já chama nos dois.
2. **Ela só roda se o valor chegou diferente do que estava lá.** Para rodar sempre: `DOREPLIFETIME_CONDITION_NOTIFY` com `REPNOTIFY_Always`.
3. **Não há ordem entre dois `OnRep`.** Valores que só fazem sentido juntos vão na mesma `USTRUCT`, ou viram um só. Aqui, morto não é um `bool`: é a vida em zero.

## Por que o RPC não chega

| Tipo | Quem chama | Onde roda |
|---|---|---|
| `Server` | o cliente **dono** do ator | no servidor. De qualquer outro cliente, some sem aviso |
| `Client` | o servidor | na máquina do dono. Sem dono, roda no próprio servidor |
| `NetMulticast` | o servidor | no servidor e em todo cliente para quem o ator é relevante. Chamado de um cliente, roda só nele |

O dono é quem possui o ator, subindo por `GetOwner()` até um `APlayerController`. Na prática:

- **A porta não tem dono.** O pedido sai do corpo do jogador e leva a porta como parâmetro. É o `UMaosEmRede` desta skill.
- **A arma que é um ator separado** precisa de `SetOwner(Corpo)` no servidor, antes do primeiro RPC.
- **O componente** precisa de `SetIsReplicatedByDefault(true)`, e o ator, de `bReplicates = true`.
- **`Client` no construtor ou no começo do login** se perde: o primeiro lugar seguro é `PostLogin`.
- **No mesmo envio, o RPC roda antes das variáveis** (menos o `NetMulticast` `Unreliable`, que roda depois). Quem lê no RPC o valor que acabou de mudar lê o velho. Mande o valor como parâmetro.

`Reliable` para o que não pode faltar, e com limite de vezes por segundo: um botão martelado enche a fila e derruba a conexão. `Unreliable` para efeito, e nunca dentro de `Tick` como `Reliable`.

## Como fazer

1. **Decida onde cada coisa mora** pela tabela de cima, antes de escrever. Vida no corpo; bolsa e placar no Player State; cronômetro no Game State.
2. **Mude só no servidor.** Variável mudada no cliente não sobe: fica errada só naquela tela.
3. **Uma função aplica o estado,** e é chamada de três lugares: no `OnRep`, no servidor depois de mudar, e no `BeginPlay`. Quem entra agora recebe os valores antes do `BeginPlay`, e um evento ligado ali já passou.
4. **O que se move no tempo viaja como hora, e não como posição.** A porta manda "abriu em 312,4 s" no relógio do servidor. Cada máquina calcula o ângulo, e quem chega depois já a vê aberta, sem animação. O cronômetro manda a hora em que acaba.
5. **O cliente pede, o servidor confere.** Mostre o efeito na hora, só como aparência, e deixe dano, item e placar para a resposta.
6. **Trate recusa como normal.** Ping ruim causa recusa. Ignore o pedido em `_Implementation`. O `_Validate` que devolve falso **desconecta** o jogador: use só para o que um jogo sem alteração nunca manda.
7. **Para lista, Fast Array.** Só o item que mudou viaja. Toda mudança passa por uma função que chama `MarkItemDirty`, ou `MarkArrayDirty` ao tirar. Quem esquece vê a lista parada no cliente.
8. **Morrer e renascer são do Game Mode.** `UnPossess`, depois `RestartPlayer`. O temporizador guarda ponteiro fraco: a pessoa pode sair do jogo antes. Cair do mapa não passa por dano, e a engine só destrói o corpo: avise o Game Mode em `FellOutOfWorld`, ou ninguém renasce.
9. **Troque de fase com `ServerTravel` e `bUseSeamlessTravel`.** O que precisa atravessar é copiado em `APlayerState::CopyProperties`.
10. **Movimento é do `CharacterMovementComponent`:** ele já prevê, corrige e suaviza. Não replique posição de personagem à mão. Mudar a velocidade ou a posição fora dele, só no cliente, vira puxão: veja `unreal-character-input`.
11. **Teste como cliente, com atraso, desde o primeiro dia.**

## O que nunca confiar ao cliente

| O cliente manda | O servidor confere |
|---|---|
| "Atirei daqui, para lá" | vivo; tem bala; cadência; origem perto dos olhos que ele conhece, e sem parede no meio; direção perto da mira |
| "Acertei fulano, 80 de dano" | não existe esse RPC. O servidor traça e o dano sai da classe |
| "Usei este objeto" | ainda existe; está perto; o jogador está vivo |
| "Largue 5 desta casa" | a casa existe; quantidade maior que zero e até o que há nela. Negativo criaria itens |
| `float` e `double` | escritos para `NaN` não passar: `!(x <= limite)` recusa, `x > limite` deixa |
| Hora, preço, sorteio, resultado | nunca aceite |

Com um jogador hospedando, o servidor é a máquina dele. Isso segura os convidados, e não o anfitrião. Contra ele, só servidor dedicado.

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Unreal: projeto, vida e morte, personagem, placar | [references/unreal.md](references/unreal.md) | compila e a lógica foi testada; não rodou no editor |
| Unreal: porta, item no chão, bolsa em Fast Array | [references/porta-e-bolsa.md](references/porta-e-bolsa.md) | compila e a lógica foi testada; não rodou no editor |
| Unreal: tiro por RPC, validado | [references/tiro.md](references/tiro.md) | compila e a lógica foi testada; não rodou no editor |
| Unreal: salas, convite, troca de fase, servidor dedicado | [references/salas-e-fases.md](references/salas-e-fases.md) | compila; não rodou no editor |

Para muitos atores, banda no limite, Iris, ou para medir a rede: [references/desempenho-e-iris.md](references/desempenho-e-iris.md).

## O que a lógica entrega

Medido nos testes:

| Situação | Resultado |
|---|---|
| 10 tiros por segundo por 10 minutos, a 30, 60 e 144 quadros, com 200 ms de ping e 5% de perda | a cadência não recusa nenhum tiro honesto. Sem a folga de 0,6 s, recusaria 1 em cada 3. Correndo, a origem recusa menos de 1 em 50 |
| O mesmo, com 500 ms e 10% de perda | recusa 1 em 15 parado, e 1 em 3 correndo |
| Cliente alterado pedindo 50 tiros por segundo, por 10 s | no máximo 107, contra 100 do honesto |
| Um minuto parado e 100 tiros de uma vez | no máximo 7 |
| Porta: quem entra um minuto depois; quem aperta no meio do caminho; cinco pessoas apertando sem parar | já aberta; volta de onde está; nenhum salto |
| Bolsa: 2.000 mudanças sorteadas, com uma cópia que só recebe o que foi marcado | a cópia nunca fica diferente, e nenhum item aparece ou some |

## Valores de partida

| Ajuste | Valor | Origem |
|---|---|---|
| Renascer, e proteção ao nascer | 3 s e 2 s | ponto de partida |
| Folga da cadência no servidor | 0,6 s | medido: cobre o reenvio de um tiro perdido, com 200 ms de ping. O preço são 7 tiros guardados |
| Distância da origem do tiro | 60 cm, mais 0,2 s da velocidade do corpo | ponto de partida |
| Desvio entre o tiro e a mira | 60° | ponto de partida: 1.800°/s durante 33 ms, um pacote perdido |
| Servidor dedicado | 30 atualizações por segundo | `NetServerMaxTickRate` da engine |
| Rede de teste | 500 ms de ida e volta, 10% de perda | o que a Epic recomenda para achar defeito. Para julgar se está gostoso, 100 ms e 5% |

## Verifique

- *Play* com 3 jogadores, *Net Mode* em *Play As Client* e *Network Emulation* ligada. Mate um: ele cai nas três janelas, some, e volta 3 s depois em outro ponto, com a bolsa.
- Abra uma porta, feche outra que começa aberta, mate alguém, e só então entre com mais um cliente. Ele vê as duas portas como estão, sem animação, e o placar certo.
- Faça o papel do trapaceiro: em `NaFrente()`, troque 250 por 2000 e use a porta a 10 m. O cliente pede, e o servidor não abre.
- Com 100 ms de ida e volta e 5% de perda na *Network Emulation*, e `Pente` em 1000, atire por um minuto. `Log LogArmaEmRede Verbose`, no console de quem hospeda, mostra no máximo uma ou outra recusa. Com 500 ms e 10% elas são muitas, e o que se confere é que ninguém é desconectado.
- Pule para fora do mapa: a morte conta, e você volta em 3 s.
- Dois jogadores pegam o mesmo item ao mesmo tempo: só um fica com ele.
- Feche o jogo de quem hospeda. Os outros voltam ao menu com um aviso, e conseguem abrir outra sala.
- Troque de fase com todos conectados, fora do editor: placar e bolsa atravessam.
- `Automation RunTest Forja.Rede`, no console do editor, roda os testes da lógica no seu projeto.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/cpp.mjs unreal-replication`.

## Armadilhas

- **Funciona no *Play As Listen Server*.** Quem hospeda é servidor e cliente ao mesmo tempo, e esconde quase tudo. Teste como cliente.
- **`GetPlayerController(0)` no servidor** é sempre o primeiro jogador. Use o controle do corpo que está envolvido.
- **`GetAuthGameMode()` no cliente devolve nulo.** O que a tela precisa saber vai para o Game State.
- **`GetLifetimeReplicatedProps` sem `Super::`:** some tudo o que a classe mãe replica.
- **Mudar variável de ator dormente sem `FlushNetDormancy()` antes.** Às vezes chega, às vezes não. `net.DormancyValidate 2` avisa no log.
- **Corpo escondido e sem colisão some da rede.** Com os dois, a engine o considera irrelevante e o destrói nos clientes. Esconda na tela de cada um, e não no servidor.
- **Todos renascem no mesmo ponto em que entraram.** A engine reaproveita o primeiro *Player Start* de cada um. `ShouldSpawnAtStartSpot` devolvendo falso resolve.
- **Traço de tiro em `ECC_Visibility` atravessa personagem.** De fábrica, a cápsula e a malha ignoram esse canal. Use `ECC_Pawn`, ou um canal só para armas.
- **A ordem do Fast Array muda entre as máquinas.** Guarde a casa no item, e nunca use a posição na lista.
- **Tocar som em `NetMulticast` no servidor dedicado** é trabalho jogado fora, e osso de personagem lá costuma estar parado: não tire do esqueleto a origem do tiro.
- **Trocar `AGameModeBase` por `AGameMode` sem trocar `AGameStateBase` por `AGameState`.** Os dois andam em par.

## Skills vizinhas

`multiplayer-netcode` explica previsão, reconciliação e interpolação, e traz para a Unreal o alvo que volta no tempo. `unreal-character-input` faz o movimento em rede. `unreal-savegame` grava. `unreal-ai` move inimigos: eles só pensam no servidor. `unreal-workflow` tem os comandos de compilar e testar. `automated-playtest` roda clientes sem ninguém jogando. `steam-release` cuida da loja.

Fontes, abertas em 30/12/2026: [visão geral da rede](https://dev.epicgames.com/documentation/en-us/unreal-engine/networking-overview-for-unreal-engine), [variáveis replicadas](https://dev.epicgames.com/documentation/en-us/unreal-engine/replicate-actor-properties-in-unreal-engine), [RPC](https://dev.epicgames.com/documentation/en-us/unreal-engine/remote-procedure-calls-in-unreal-engine) (tabela de quem chama e onde roda, e a desconexão do `_Validate`), [ordem de execução](https://dev.epicgames.com/documentation/en-us/unreal-engine/replicated-object-execution-order-in-unreal-engine), [dono e conexão](https://dev.epicgames.com/documentation/en-us/unreal-engine/actor-owner-and-owning-connection-in-unreal-engine), [papéis](https://dev.epicgames.com/documentation/en-us/unreal-engine/actor-role-and-remote-role-in-unreal-engine), [Game Mode e Game State](https://dev.epicgames.com/documentation/en-us/unreal-engine/game-mode-and-game-state-in-unreal-engine), [`AGameModeBase`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/AGameModeBase), [`FFastArraySerializer`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/NetCore/FFastArraySerializer), [dormência](https://dev.epicgames.com/documentation/en-us/unreal-engine/actor-network-dormancy-in-unreal-engine), [relevância](https://dev.epicgames.com/documentation/en-us/unreal-engine/actor-relevancy-in-unreal-engine), [Network Emulation](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-network-emulation-in-unreal-engine) e [primeiro multiplayer](https://dev.epicgames.com/documentation/en-us/unreal-engine/multiplayer-programming-quick-start-for-unreal-engine) (o servidor não recebe o `OnRep`). São conhecimento da área, sem página que diga: os canais que cápsula e malha ignoram, a ordem do Fast Array, os valores chegarem antes do `BeginPlay` e o esqueleto parado no servidor dedicado.
