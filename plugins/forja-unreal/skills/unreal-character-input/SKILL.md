---
name: unreal-character-input
description: Monta o personagem na Unreal, em C++, com Enhanced Input, pausa, foco no menu e pulo que não teleporta em rede. Use quando a tecla não faz nada, o controle trava no menu, o pulo volta atrás no online, ou quando pedirem "Input Mapping Context", "Common UI" ou "tela dividida na Unreal".
metadata:
  forja-origem: complementar
  forja-verificacao: unreal, script, fonte
---

# Unreal: personagem e Enhanced Input

Na Unreal, um aperto de tecla atravessa cinco classes até virar movimento, e cada uma tem um lugar certo. Quando o código cai no lugar errado, o jogo funciona sozinho no editor e quebra ao renascer, ao pausar ou com dois jogadores. Esta skill monta a cadeia inteira em C++, cria os assets de entrada por script e põe o pulo onde o servidor também o calcula.

O C++ compila e a lógica foi testada fora da Unreal. No editor, o código não foi executado; confirme na sua versão. Escrito para a 5.9.

## Quando usar

- Projeto novo de Unreal com personagem, ou personagem que não obedece às teclas.
- O menu de pausa abre e não fecha, ou o controle não anda nele.
- Em rede, o pulo da borda ou o pulo apertado cedo termina em um puxão para trás.
- Dois jogadores no mesmo computador.
- Agachar não faz nada, correr dá puxão no online, ou o dash mal anda no chão e voa longe no ar.

**Não é esta skill:** os números do pulo e da corrida, ou um jogo só para um jogador (`character-controller`); tela de remapear, ícones por aparelho e toque (`input-handling`); câmera (`camera-systems`); vida, itens e RPC em rede (`unreal-replication`); ligar o agente ao editor (`unreal-workflow`).

## Peça assim

> Projeto Unreal **[5.9]**, em C++, módulo **[SeuJogo]**. Monte o personagem em **[terceira pessoa]** com Enhanced Input: ações mover, olhar, pular, atacar e pausar, em teclado e controle, criadas por script de Python em `/Game/Entrada`. O pulo tem **[220 cm]** em **[0,36 s]**, tolerância de borda de 0,10 s e memória do botão de 0,12 s, decididos dentro do `CharacterMovementComponent`, com *saved moves*. A pausa troca o contexto de entrada, põe o foco no primeiro botão e funciona só com o controle. **[1 ou 2]** jogadores na tela. Prove com `p.NetShowCorrections 1`, como cliente, com 100 ms de atraso: nenhuma correção ao pular da borda.

## A cadeia, e o que mora em cada classe

| Classe | O que mora nela | Vive até | Em rede, existe |
|---|---|---|---|
| `AGameModeBase` | que personagem e que controle nascem, e as regras | trocar de fase | só no servidor |
| `ULocalPlayer` | contextos ativos e teclas trocadas | sair do jogo | só na máquina da pessoa |
| `APlayerController` | contextos, pausa, menu | trocar de fase | no servidor e na máquina do dono |
| `ACharacter` | mover, pular, atacar | morrer | em todas |
| `UCharacterMovementComponent` | tudo o que muda posição e velocidade | com o personagem | em todas |

A dúvida mais comum é onde ligar cada ação. Se ela vale com o personagem morto (pausar, placar), é no controle. Se é do corpo, é no personagem: ele morre, e a ligação morre junto.

## Enhanced Input em seis peças

1. **Input Action** é o que a pessoa quer fazer: sim ou não, um eixo, ou dois. Um arquivo por ação.
2. **Input Mapping Context** diz que tecla faz cada ação. Um por situação: a pé, no carro, no menu.
3. **Modificador** muda o número antes da ação. Tecla só entrega X. W usa *Swizzle* para virar Y, A usa *Negate*, S usa os dois. No analógico, *Dead Zone* de 0,2.
4. **Gatilho** decide quando a ação dispara. Sem nenhum, `Started` no aperto, `Triggered` a cada quadro, `Completed` ao soltar.
5. **Prioridade:** com a mesma tecla em dois contextos ativos, vence o número maior, e a ação de baixo não recebe nada.
6. **Remapeamento:** com *Enable User Settings* ligado e o contexto registrado, a engine guarda e reaplica as trocas de cada jogador.

| Pedido | Gatilho | Onde ligar |
|---|---|---|
| Pular, atacar | nenhum | `Started` |
| Pulo de altura variável | nenhum | `Started` e `Completed` |
| Mover, olhar | nenhum | `Triggered` |
| Segurar para carregar | *Hold* | `Ongoing` enquanto carrega, `Triggered` pronto, `Canceled` se soltar antes |
| Toque curto e longo na mesma tecla | *Tap* e *Hold*, em duas ações | `Triggered` nas duas |
| Atalho com outra tecla | *Chorded Action* | `Triggered` |

## Como fazer

1. **Configure por arquivo.** *Game Mode* padrão, *Enable User Settings* e a pasta que vai no pacote são três linhas de `.ini`. Menos clique, e a mudança aparece no controle de versão.
2. **Crie os assets de entrada por script.** Asset da Unreal é binário: ninguém revisa um clique errado em *Negate*. [scripts/criar_entrada.py](scripts/criar_entrada.py) tem as ações e as teclas em uma tabela e pode rodar de novo.
3. **Contextos no `APlayerController`,** em `SetupInputComponent`. A função só roda na máquina de quem joga, e o controle sobrevive à morte do personagem.
4. **Ações do corpo no personagem,** em `SetupPlayerInputComponent`. Ali só se anota o pedido; quem decide é o componente de movimento.
5. **Decida o pulo dentro do passo de movimento.** O cliente prevê, o servidor refaz com o mesmo pedido e o mesmo tempo, e os dois chegam ao mesmo lugar.
6. **Mande o pedido, e não o resultado.** "Apertou" e "está segurando" cabem em dois bits. O servidor roda a tolerância de borda e a memória com o relógio dele, então ninguém ganha pulo no ar mudando o cliente.
7. **Guarde o estado em cada passo.** Quando o servidor corrige, o cliente refaz os passos pendentes. Sem devolver o estado do começo, o pulo some na repetição.
8. **Pause trocando o contexto,** e não só parando o tempo. Marque *Trigger When Paused* nas ações do menu, senão ele abre e não fecha.
9. **Ponha o foco em um botão** assim que a tela abrir. Sem foco, o controle não tem de onde andar.
10. **Teste como cliente, com atraso.** Quem hospeda não sente nenhum desses erros.

## Agachar, correr e dash

O código e o caminho em Blueprint estão em [references/unreal.md](references/unreal.md), na seção 4.

| Pedido | Como | O erro comum |
|---|---|---|
| Agachar | a engine já faz, com rede: `Crouch` e `UnCrouch` | *Can Crouch* vem desligado, e nada acontece |
| Correr | um bit no pedido, lido em `GetMaxSpeed` | trocar *Max Walk Speed* só no cliente: puxão |
| Dash | velocidade ditada por 0,18 s, sem atrito nem gravidade: 500 cm no chão e no ar | *Launch Character* de 2000 cm/s: 1 m no chão, onde o atrito freia, e 13 m no ar |

## Qual movimento usar

| Seu caso | Use |
|---|---|
| Humanoide em cápsula, com ou sem rede | `CharacterMovementComponent`, que é o desta skill |
| Quadrúpede, nave, gravidade para qualquer lado, corpo empurrado pela física em rede | *Mover*, sabendo que na 5.9 ele ainda é [Experimental](https://dev.epicgames.com/documentation/en-us/unreal-engine/mover-in-unreal-engine): a Epic avisa que os nomes e os dados podem mudar |
| Carro | [*Chaos Vehicles*](https://dev.epicgames.com/documentation/en-us/unreal-engine/vehicles-in-unreal-engine), com os ajustes de `vehicle-handling` |
| Câmera livre, cursor, drone de espectador | `APawn` com *Floating Pawn Movement* |

A Epic diz que o *Mover* vai suceder o `CharacterMovementComponent`, e que pretende manter o antigo por bastante tempo. Trocar no meio de um projeto não se paga: o modelo de rede é outro.

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Unreal | [references/unreal.md](references/unreal.md) | compila e a lógica foi testada; não rodou no editor |

São os arquivos de projeto, o script dos assets, o movimento com *saved moves*, o personagem com agachar, correr e dash, o controle com pausa e foco, a tela com *Common UI* e o modo para dois jogadores.

## O que a lógica entrega

Medido nos testes, com cliente e servidor rodando a mesma conta e uma rede simulada entre eles, a 5 m/s:

| Situação | Resultado |
|---|---|
| Pular 0,06 s depois da borda, apertar 0,08 s antes de pousar, soltar cedo; 100 ms de ping, a 30, 60 e 144 quadros | nenhuma correção |
| O mesmo, com a borda decidida só no cliente | o servidor recusa o pulo e puxa o corpo 1,7 m |
| O mesmo, com a memória do botão só no cliente | puxão de 1 m |
| O mesmo, com o corte do pulo só no cliente | puxão de 0,4 m |
| O mesmo, com o dash só no cliente | puxão de 2,3 m |
| Servidor move o corpo 30 cm sem avisar, em 60 momentos diferentes | o cliente refaz os passos, e o pulo e o dash continuam inteiros |
| 20% dos pacotes perdidos, 200 partidas de 3 pulos | 3 pulos nos dois lados, em todas |

## Valores de partida

| Ajuste | Valor | Origem |
|---|---|---|
| Pulo, borda e memória | 220 cm em 0,36 s, 0,10 s e 0,12 s | `character-controller` |
| Zona morta | 0,2 a 1, radial | `input-handling` |
| Prioridade dos contextos | 0 a pé; 1 no que soma; 10 no que cobre tudo | ponto de partida |
| *Hold* para carregar | 0,4 a 0,6 s; o padrão da engine é 1 s | ponto de partida |
| Erro que o servidor aceita | 1,7 cm, a raiz do `MAXPOSITIONERRORSQUARED` de 3 | conhecimento: confira no `BaseGame.ini` da sua versão |

## Verifique

- `showdebug enhancedinput`, no console, mostra os contextos e o valor de cada ação ao vivo. Aperte W, A, S e D: (0, 1), (−1, 0), (0, −1) e (1, 0).
- Morra e renasça: as teclas continuam respondendo, e uma vez só por aperto.
- Só com o controle: abra a pausa no botão Start, mude de botão, volte ao jogo.
- *Play As Client* com 100 ms de atraso e `p.NetShowCorrections 1`: pule da borda 20 vezes. Nenhuma marca vermelha.
- `p.NetForceClientAdjustmentPercent 0.05`: com correções à força, o pulo não some e o som não repete.
- `python3 scripts/criar_entrada.py --teste`, depois de mudar a tabela de teclas.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/cpp.mjs unreal-character-input` e `node bancada/scripts.mjs unreal-character-input`.

## Armadilhas

- **Nada responde.** Nesta ordem: o contexto foi adicionado (`showdebug`); os campos das ações não estão vazios no Blueprint filho; o *Game Mode* do nível é o seu; o personagem foi possuído.
- **Esc fecha o jogo em vez de abrir o menu.** Só no editor: ali, Esc encerra o *Play*. Teste com o Start do controle ou em *Standalone Game*.
- **Funciona até morrer.** O contexto foi posto no personagem com `BeginPlay`, e o corpo novo não o tem, ou o tem duas vezes.
- **Input no `Tick` com `IsInputKeyDown`:** ignora contexto, prioridade, remapeamento e pausa.
- **Menu em `UIOnly`** corta o Enhanced Input inteiro, inclusive o botão de voltar. Use `GameAndUI` com o contexto do jogo removido.
- **Decidir movimento no `Tick` do personagem,** em rede: o servidor não roda aquilo com o mesmo tempo. Vá para dentro do componente.
- **RPC para pular.** Chega depois, fora de ordem com o movimento, e vira correção. O pulo viaja no próprio passo.
- **Tutorial com `BindAxis` e *Action Mappings*** é o sistema antigo. Não misture os dois.
- **Dois jogadores com `GetPlayerController(0)`** espalhado no código: tudo vai para o primeiro. Pegue o controle do próprio personagem.

## Skills vizinhas

`character-controller` explica os números do pulo e da corrida. `input-handling` traz o remapeamento, os ícones e o toque em C++ da Unreal. `camera-systems` e `game-feel` completam o personagem. `unreal-replication` cuida do resto da partida em rede. `multiplayer-netcode` explica previsão e correção em qualquer engine. `unreal-workflow` prepara o projeto e o agente. `hud-ux` desenha o menu.

Fontes, abertas em 30/12/2026: [Enhanced Input](https://dev.epicgames.com/documentation/en-us/unreal-engine/enhanced-input-in-unreal-engine), [Game Mode](https://dev.epicgames.com/documentation/en-us/unreal-engine/game-mode-and-game-state-in-unreal-engine), [Player Controller](https://dev.epicgames.com/documentation/en-us/unreal-engine/player-controllers-in-unreal-engine), [movimento em rede](https://dev.epicgames.com/documentation/en-us/unreal-engine/understanding-networked-movement-in-the-character-movement-component-for-unreal-engine), [Mover e Character Movement](https://dev.epicgames.com/documentation/en-us/unreal-engine/comparing-mover-and-character-movement-component-in-unreal-engine), [entrada no Common UI](https://dev.epicgames.com/documentation/en-us/unreal-engine/input-fundamentals-for-commonui-in-unreal-engine) e [comandos de console](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-console-variables-reference).
