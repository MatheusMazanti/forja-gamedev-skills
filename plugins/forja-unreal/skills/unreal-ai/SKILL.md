---
name: unreal-ai
description: Monta a IA da Unreal em C++, com AI Perception, Behavior Tree ou State Tree, EQS e equipes. Use quando o inimigo não anda, não me vê, me segue pela parede, a árvore trava em um nó, ou quando pedirem "Behavior Tree", "State Tree", "Blackboard", "EQS" ou "AIController".
metadata:
  forja-origem: complementar
  forja-verificacao: unreal, fonte
---

# Unreal: IA de inimigos e NPCs

A Unreal já traz os sentidos, a árvore, o caminho e o depurador. O que ela não traz é o que faz o inimigo parecer justo: ele nota na hora, persegue através da parede e bate sem avisar. Esta skill liga as peças da engine e põe o tempo no meio.

O código compila e a lógica foi testada; no editor, não foi executado aqui; confirme na sua versão. Os nomes, menus e campos foram lidos na documentação da 5.9, listada no fim. O que é prática da área está dito.

## Quando usar

- Inimigo, guarda ou NPC em um projeto Unreal, com visão, audição, equipes ou comportamento que um designer vai editar.
- O inimigo existe e não anda, não enxerga, ou sabe demais.
- Escolher entre Behavior Tree e State Tree.

**Não é esta skill:** um inimigo que patrulha, vê e ataca, pronto e sem árvore (`enemy-ai`, que tem o código completo para Unreal); navmesh, multidão e porta que fecha (`recast-navigation`); dano e vida (`combat-system`).

## Peça assim

> No meu projeto Unreal, faça a IA do **[guarda]** com **[State Tree]** a partir dos arquivos desta skill. Sentidos por *AI Perception*: visão de **[12 m]** e **[110°]**, audição de **[15 m]**, dano. Ele desconfia em **[0,3 s]** e tem certeza em **[0,6 s]**; perseguindo, vai ao último lugar onde me viu, e não onde estou. Times por `GenericTeamId`: jogador 0, guardas 1. Golpe com **[0,45 s]** de aviso, no corpo, e a árvore só manda começar. Diga cada asset que eu preciso criar e cada campo que preciso preencher. Depois, confira no Gameplay Debugger: controlador, navmesh, estado ativo e alvo percebido.

## Como fazer

1. **Veja se ele anda antes de fazer pensar.** Um `MoveTo` para um ponto fixo prova o navmesh, o controlador e o corpo. Metade dos defeitos de IA é daqui: a tabela *Ele não anda* está abaixo.
2. **Escolha uma estrutura só,** com a próxima tabela. Duas árvores no mesmo inimigo brigam.
3. **Ponha os times** antes da visão. Quem não diz o time é neutro, e o jogador fica invisível.
4. **Junte os sentidos em um lugar,** o controlador, e resuma em poucos valores: conhecimento, alvo à vista, último lugar e se dá para bater. A árvore lê isso, e nada mais.
5. **O corpo executa, a árvore manda.** O golpe mora em um componente. A tarefa manda começar e espera acabar. Assim ele serve para as duas árvores, e interromper é um `Cancelar()`.
6. **Persiga o lugar, não o ator.** `MoveTo` com um ator como destino se atualiza sozinho, mesmo com o jogador escondido.
7. **Depure com o jogo rodando,** e não relendo a árvore: `EnableGDT` no console.

## Código, Behavior Tree ou State Tree

| | Código em C++ | *Behavior Tree* | *State Tree* |
|---|---|---|---|
| O que é, pela documentação | | árvore de ramos por prioridade, com a memória em um *Blackboard*; reage a eventos, sem reler tudo a cada quadro | máquina de estados em hierarquia, com seletores de árvore e transições de máquina |
| Quando decide de novo | quando você escreve | uma condição observada muda e interrompe o ramo | só nas transições que você marcou |
| Dados | variáveis | chaves do *Blackboard* | ligação direta com campos do controlador e do corpo, sem *Blackboard* |
| Bom para | até uns 8 estados, testado sem abrir o editor | "faça a coisa mais importante que der" | fases claras: patrulha, alerta, combate; chefes; objetos que não são IA |
| Ruim para | designer que quer mexer | sequência longa que volta ao meio | muitas interrupções vindas de todo lado: cada uma é uma transição |
| Precisa de | nada | nada | plugins *StateTree* e *GameplayStateTree* |

As três primeiras linhas saem da documentação; as duas de "bom" e "ruim" são prática da área. Em projeto novo, sem equipe que já conheça uma delas: *State Tree* se você consegue desenhar os estados em um papel, *Behavior Tree* se a lista é de prioridades. A Behavior Tree também roda uma State Tree dentro de uma tarefa (`UBTTask_RunStateTree`), então dá para mudar aos poucos.

## Código

| Quero | Abra | Prova |
|---|---|---|
| sentidos, times, memória e golpe: a base das duas árvores | [references/base.md](references/base.md) | compila e a lógica foi testada; não rodou no editor |
| Behavior Tree: serviço, tarefa e o desenho da árvore | [references/behavior-tree.md](references/behavior-tree.md) | compila; não rodou no editor |
| State Tree: tarefa em C++ e o desenho dos estados | [references/state-tree.md](references/state-tree.md) | compila; não rodou no editor |
| escolher onde ficar (EQS), e lugares para usar (Smart Objects) | [references/posicao.md](references/posicao.md) | compila; não rodou no editor |

Comece pela base e abra só uma das árvores.

## Ele não anda

Rode o jogo, digite `EnableGDT` no console e olhe para ele. Siga a ordem: a primeira linha que falhar é a causa.

| Veja | Se falhar, é | Conserto |
|---|---|---|
| a parte *AI* mostra o nome do controlador | o controlador não nasceu | *AI Controller Class* preenchido e *Auto Possess AI* em *Placed in World or Spawned*. O valor de fábrica só vale para quem já está na fase |
| há verde embaixo dele (`0` no teclado numérico, ou `P` no editor) | não há navmesh ali | *Nav Mesh Bounds Volume* cobrindo o chão. Mapa montado em jogo pede *Runtime Generation* em *Dynamic* |
| há verde no destino | alvo no ar, em cima de caixa, em ilha solta | projete o destino no navmesh, ou aceite caminho parcial |
| *Behavior* mostra a árvore rodando | ninguém chamou `RunBehaviorTree`, ou a State Tree não começou | chame em `OnPossess`; na State Tree, use o componente *State Tree AI* e o esquema dele |
| a tarefa ativa é a de andar | uma condição barra o ramo, ou uma tarefa sua nunca termina | tarefa em C++ que devolve `InProgress` precisa de `FinishLatentTask` |
| *Movement Mode* é *Walking* | ele nasceu dentro do chão ou caindo | suba o ponto de nascimento metade da altura da cápsula |
| o corpo anda, mas parado no lugar | animação com *Root Motion*, ou *Max Walk Speed* em 0 | desligue um, ou suba o outro |

*Move To* precisa de um componente de movimento: em `Character` já vem; em `Pawn` comum, adicione *Floating Pawn Movement*. No cliente de um jogo em rede, `GetController()` do inimigo é nulo: a IA só existe no servidor.

## Ele não me vê, ou me vê demais

| Sintoma | Causa | Conserto |
|---|---|---|
| nunca vê o jogador | ator sem time é neutro, e só *Detect Enemies* está ligado | dê time ao jogador, como em [references/base.md](references/base.md). Só em Blueprint, ligue *Detect Neutrals* e filtre por *Tag*: a documentação diz que o time só se define em C++ |
| vê um cone com o dobro da largura | *Peripheral Vision Half Angle* é metade | 55 para um cone de 110° |
| vê através da parede | a malha não bloqueia o canal da visão | *Project Settings → AI System → Default Sight Collision Channel*, e a parede bloqueando esse canal |
| não vê quem está atrás de uma mureta, com a cabeça de fora | o raio vai ao centro do ator | implemente `IAISightTargetInterface` no jogador e teste também a cabeça (prática da área) |
| não vê uma caixa ou uma isca | só *Pawn* se registra sozinho | componente *AI Perception Stimuli Source* nela |
| persegue para sempre | *Max Age* em 0 quer dizer "nunca esquece" | dê uma idade, e ligue *Forget Stale Actors* em *Project Settings → AI System* |
| reage de novo quando eu sumo | o mesmo evento avisa a entrada e a saída | teste `WasSuccessfullySensed()` antes de agir |
| pisca entre ver e não ver | raio de perder igual ao de ver | *Lose Sight Radius* uns 15% maior |
| não reage a tiro pelas costas | dano não vira estímulo sozinho | chame `ReportDamageEvent` em `TakeDamage` |

## Valores de partida

| O quê | Valor |
|---|---|
| Visão: ver, perder, meio cone | 1200 cm; 1400 cm; 55° |
| Audição | 1500 cm. Passo andando, `MaxRange` 400; correndo, 900; tiro, `Loudness` 2, que dobra o alcance |
| Desconfiar e ter certeza | 0,3 s e 0,6 s; de perto, 0,38 s |
| Certeza sem ver; suspeita sem estímulo | 3 s; 10 s |
| Aviso, golpe, descanso | 0,45 s; 0,15 s; 0,9 s |
| Andar; correr | 150 e 400 cm/s |
| Ler os sentidos; consultar EQS | 0,1 s; 0,5 s ou mais |

São pontos de partida. Notar e bater usam os números de `enemy-ai`, medidos no teste a 30, 60 e 144 quadros por segundo.

## Verifique

- `EnableGDT` com o jogo rodando: o controlador aparece, o alvo percebido é o jogador, e o último lugar conhecido fica parado quando você se esconde.
- Passe correndo na frente dele, a 10 m, por 0,2 s: ele não reage. Fique 0,4 s: vem conferir. Fique 0,6 s: persegue.
- Esconda-se atrás de uma parede e dê a volta: ele vai ao lugar onde viu você, e não a você.
- Atire para o alto a 12 m, fora da vista: ele vai conferir o barulho, andando.
- Crie um inimigo durante o jogo, com `SpawnActor`: ele se comporta como o que já estava na fase.
- Ponha dez inimigos com a mesma árvore: nenhum repete o gesto de outro no mesmo instante. Se repetir, há dado guardado em membro do nó.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/cpp.mjs unreal-ai`.

## Depurar

| Ferramenta | Abra com | Mostra |
|---|---|---|
| *Gameplay Debugger* | tecla `'` ou `EnableGDT` no console. No teclado numérico: `0` navmesh, `1` IA, `2` Behavior Tree e *Blackboard*, `3` EQS, `4` percepção | o que ele pensa agora |
| *Visual Logger* | `VisLog` no console, ou *Developer Tools → Visual Logger* | o que ele pensou, quadro a quadro, depois que aconteceu |
| Árvore aberta no editor, com o jogo rodando | duplo clique no asset | o ramo ativo; aceita *breakpoint* |
| *State Tree Debugger* | *Window → Debugger*, no asset | estados, transições e valores gravados |
| Caminhos | `ai.debug.DrawPaths 1` | por onde ele vai |

Para um defeito que só acontece às vezes, use o *Visual Logger* e escreva nele as suas decisões:

```cpp
#include "VisualLogger/VisualLogger.h"
UE_VLOG(this, LogTemp, Log, TEXT("Alerta %.2f, lugar %s"), Alerta, *Lugar.ToString());
UE_VLOG_LOCATION(this, LogTemp, Log, Lugar, 30.f, FColor::Red, TEXT("último lugar"));
```

## Armadilhas

- **Guardar estado em membro da tarefa ou do serviço.** O nó da Behavior Tree é um só para todos os inimigos com a mesma árvore. Guarde no corpo, no controlador ou na memória do nó (`NodeMemory`, com `GetInstanceMemorySize`). Na State Tree, nos dados da instância.
- **Ligar a bandeira de `Tick` na mão.** `INIT_TASK_NODE_NOTIFY_FLAGS()` e `INIT_SERVICE_NODE_NOTIFY_FLAGS()` no construtor ligam só o que a classe sobrescreve.
- **Condição como tarefa.** A documentação recomenda *Decorator*: ele mostra o que está fechado e, com *Observer Aborts*, interrompe na hora.
- **Serviço em Blueprint em todo inimigo.** É mais lento que em C++, avisa a documentação. Aqui ele roda 10 vezes por segundo.
- **Interromper no meio do golpe.** Se a árvore sai do ramo e ninguém cancela, o golpe acerta com o inimigo já correndo. Cancele em `OnTaskFinished` e em `ExitState`, que rodam nos dois casos.
- **Todos batem juntos.** A árvore é de um inimigo, e a vez é do grupo. Use `FVezDeAtacar`, de `enemy-ai`: peça antes de começar o golpe e solte onde ele é cancelado.
- **`Pawn Sensing`** é o componente antigo, só com visão e audição. Tutorial que o usa é de antes do *AI Perception*.

## Skills vizinhas

`enemy-ai` ensina o que faz um inimigo parecer justo e tem a vez do grupo. `recast-navigation` cuida do chão e da multidão. `combat-system` dá os números. `object-pooling` guarda os projéteis. `performance-triage` quando há dezenas pensando.

Fontes, abertas em 30/12/2026: [AI Perception](https://dev.epicgames.com/documentation/en-us/unreal-engine/ai-perception-in-unreal-engine), [Behavior Tree, visão geral](https://dev.epicgames.com/documentation/en-us/unreal-engine/behavior-tree-in-unreal-engine-overview) e [guia rápido](https://dev.epicgames.com/documentation/en-us/unreal-engine/behavior-tree-in-unreal-engine-quick-start-guide), [State Tree, visão geral](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-state-tree-in-unreal-engine) e [depurador](https://dev.epicgames.com/documentation/en-us/unreal-engine/statetree-debugger-quick-start-guide), [ajustes do AI System](https://dev.epicgames.com/documentation/en-us/unreal-engine/ai-system-settings-in-the-unreal-engine-project-settings), [depuração de IA](https://dev.epicgames.com/documentation/en-us/unreal-engine/ai-debugging-in-unreal-engine), [Visual Logger](https://dev.epicgames.com/documentation/en-us/unreal-engine/visual-logger-in-unreal-engine), [UBTTaskNode](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/AIModule/UBTTaskNode), [AAIController](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/AIModule/AAIController) e [comandos de console](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-console-commands-reference).
