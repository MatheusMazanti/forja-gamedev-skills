---
name: unreal-savegame
description: Salva fases inteiras na Unreal com USaveGame, slots e o estado de cada ator. Use quando o baú abre de novo ao voltar para a fase, o inimigo morto ressuscita, o save some depois de renomear uma classe, ou quando pedirem "SaveGame", "LoadGameFromSlot", "salvar no World Partition" ou "menu Continuar".
metadata:
  forja-origem: complementar
  forja-verificacao: unreal, fonte
---

# Unreal: SaveGame

A Unreal grava um objeto em um slot com uma linha. O que ela não resolve é o que o jogador percebe: o baú que enche de novo, o item largado no chão que some, a fase que volta ao começo quando sai da memória. Esta skill cobre essa parte, e o que muda quando você renomeia uma classe ou troca de plataforma.

O C++ compila, e o código publicado roda inteiro em um motor de mentira da Forja, que imita o disco, as threads, a troca de fase e o World Partition. No editor, não foi executado aqui; confirme na sua versão. Funções e regras foram lidas na documentação da 5.9, listada no fim. O que é prática da área está dito.

## Quando usar

- O jogo já salva moedas, mas a fase não lembra do que aconteceu nela.
- Menu com vários saves e botão *Continuar*.
- Mundo aberto com World Partition, em que atores entram e saem da memória o tempo todo.
- Um save antigo parou de abrir depois de mudar o nome de uma classe ou de um campo.

**Não é esta skill:** gravar sem corromper, cópia de reserva e recusa de save de versão mais nova (`save-system`, que tem o código para a Unreal); o que persiste entre partidas (`economy-progression`); replicar estado em multiplayer (`multiplayer-netcode`).

## Peça assim

> Projeto Unreal **[5.9]**, com **[World Partition]**. Faça a fase lembrar de **[baús, portas, inimigos mortos e itens largados]**: um componente com identificador estável em cada ator, campos marcados com `UPROPERTY(SaveGame)` e a partida guardada em um *Game Instance Subsystem*. Recolha o estado também quando o ator sai por streaming, e não só ao gravar. Três slots, com *Continuar* no mais novo. Versione o que os atores gravam com um custom version e mostre como abrir um save antigo. Teste: abrir um baú, andar até a célula sair da memória, voltar, salvar, fechar, abrir.

## Qual função usar

| Situação | Função |
|---|---|
| Autosave e checkpoint | `AsyncSaveGameToSlot`: transforma em bytes na thread do jogo e escreve em outra. É a que a Epic recomenda |
| Save pequeno, no menu ou com o jogo pausado | `SaveGameToSlot` |
| Pôr soma de verificação, versão ou cópia em volta | `SaveGameToMemory` e `SaveDataToSlot`, que trabalham com bytes. É o caminho da `save-system` |
| Um save por jogador, com a versão já embutida | `ULocalPlayerSaveGame`, com `GetLatestDataVersion` e `HandlePostLoad` |
| Saber se existe | `DoesSaveGameExist`. Não prova que abre |
| Listar os saves | uma lista sua, em outro slot. `GetSaveGameNames` não funciona em todas as plataformas |

Pelo Blueprint, *Async Save Game to Slot* e *Async Load Game from Slot* são as mesmas.

## Como fazer

1. **Decida o dono.** A partida mora em um `UGameInstanceSubsystem`. *Game Mode*, *Player Controller* e atores morrem na troca de fase, e o estado vai junto.
2. **Dê um identificador que não muda.** Nome de ator muda quando alguém renomeia, e caminho muda quando o World Partition refaz as células. No editor, cada ator já tem um GUID, que a engine troca em quem foi duplicado. Só que ele não existe no jogo empacotado: copie para uma `UPROPERTY` ao salvar a fase e ao cozinhar.
3. **Marque só o que precisa voltar,** com `UPROPERTY(SaveGame)`. No Blueprint é a caixa *SaveGame*, nos detalhes avançados da variável.
4. **Recolha quando o ator sai, e não só ao gravar.** `EndPlay` diz o motivo: `Destroyed` quer dizer que ele sumiu do jogo; `RemovedFromWorld` e `LevelTransition`, que só saiu da memória.
5. **Devolva antes de o ator começar.** O componente aplica o estado no `BeginPlay` dele, que roda dentro do `Super::BeginPlay()` do ator. Depois dessa linha, o ator só desenha o que já está nos campos.
6. **Trate quem nasceu durante o jogo.** A fase não traz de volta o item largado. Guarde a classe e o lugar, e crie de novo ao chegar.
7. **Uma gravação por vez.** A engine avisa que a ordem de duas assíncronas não é garantida. Save, lista de slots e apagar entram na mesma fila, e *Salvar e sair* só fecha quando ela esvazia.
8. **Separe a partida velha da nova.** Ao carregar outro slot, a fase que está fechando ainda chama `EndPlay` em todo mundo. Sem uma trava, ela escreve o estado velho na partida que acabou de abrir.
9. **Versione o que os atores gravam** desde o primeiro save. Veja [references/versao-e-nomes.md](references/versao-e-nomes.md) antes de renomear qualquer coisa que já está em um save.

## O que vai para o save

| Coisa | Como guardar |
|---|---|
| Número, texto, `FName`, `FGuid`, `FTransform`, enum | direto |
| Lista e mapa | direto. Mapa dentro de mapa pede uma `USTRUCT` no meio |
| Item, arma, missão | um `FName` seu, procurado em uma Data Table. Caminho de asset quebra quando alguém move o asset |
| Outro ator da fase | o `FGuid` dele, e nunca o ponteiro |
| Campo dentro de `USTRUCT` | marque `SaveGame` também nos campos de dentro |
| Estado de um componente | copie para um campo do ator. Só os campos do próprio ator são gravados |
| Física em movimento, animação, partícula | não guarde. Recrie a partir do que aconteceu |

A marca `SaveGame` só vale quando você mesmo lê e grava o ator. No objeto que vai para o slot, a engine grava todo `UPROPERTY` que não é `Transient`, com ou sem ela.

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Unreal | [references/unreal.md](references/unreal.md) | compila, e a partida inteira roda em um motor de mentira; não rodou no editor |

São dez arquivos: o estado e as regras dele, a versão, o save com a lista de slots, o componente de identificador, o subsistema e um baú de exemplo. Para publicar, copie também o `ArquivoDoSave.h` da `save-system`: o subsistema passa a usar soma, cópia e recusa de save mais novo sem mudar o código. A mesma página diz o que ligar no editor e o cuidado com World Partition.

Para publicar em Steam ou console, abra [references/plataformas.md](references/plataformas.md).

## Valores de partida

| O quê | Valor | Origem |
|---|---|---|
| Slots no menu | 3 | ponto de partida |
| Quando gravar | em checkpoint, ao trocar de fase e no *Salvar e sair* | ponto de partida |
| Atores com identificador em uma fase | meça: o custo é ler todos de uma vez, na thread do jogo | meça com `stat unit` |
| Célula do World Partition | 128 m, carregada a 256 m do jogador | padrão da engine: 12.800 e 25.600 cm |
| Itens largados que o save guarda | limite a 100 por fase | ponto de partida; sem limite, o save e a chegada na fase crescem para sempre |

## Verifique

- Abra um baú, feche o jogo sem gravar e abra: o baú está cheio. Abra, grave, feche e abra: está vazio, com a tampa levantada, desde o primeiro quadro.
- Abra um baú, largue um item ao lado e ande até a célula dele apagar em `wp.Runtime.ToggleDrawRuntimeHash2D`: uns 500 m com os valores de fábrica, porque o alcance conta da borda do conteúdo da célula. Volte: o baú continua aberto, e o item está no chão.
- Duplique um baú com *Alt* e arraste, salve a fase e abra só o primeiro. O segundo continua fechado.
- Largue três itens, grave, saia para o menu e carregue. São três, no mesmo lugar, e não seis.
- Com uma partida aberta, carregue outro slot. Nada do que você fez na primeira aparece na segunda.
- Aperte o atalho de gravar 20 vezes em um segundo. O último estado é o que volta, e o *Output Log* não tem erro.
- Grave no meio de um pulo sobre um buraco e carregue: você volta ao último chão firme que foi salvo.
- Repita tudo no jogo **empacotado**. É lá que o GUID do editor não existe, e a cópia precisa ter funcionado.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/cpp.mjs unreal-savegame` prova que compila e que as regras estão certas. `node --test bancada/testes/unreal-save.test.mjs` joga com o subsistema, o componente e o baú publicados, no editor e empacotado, com e sem o arquivo da `save-system`, e confere que cada estrago da lista dele reprova no caso certo.

## Armadilhas

- **O baú esvaziado volta cheio.** A engine só grava o campo que difere do valor inicial da classe. Um baú com 50 moedas na fase e 0 na classe grava "nada" quando chega a zero, e a fase devolve as 50. O `ArNoDelta = true` do componente manda gravar tudo.
- **As moedas vão, e o baú volta cheio.** O pedido esperou o disco, o jogador abriu o baú nesse meio tempo, e o save levou as moedas de agora com a foto velha do baú. Quem espera na fila leva uma cópia de tudo, feita na hora do pedido.
- **Conversão de versão que nunca roda.** Um `FMemoryReader` novo não sabe com que versão os bytes foram gravados. Se ninguém disser, o ator acha que é a atual. Guarde o número ao lado dos bytes e entregue com `SetCustomVersion`.
- **Funciona no editor e falha no empacotado.** `GetActorGuid` só existe no editor, e o caminho do ator muda no cozimento.
- **O ator volta com os campos de antes, sem recarregar.** Se a célula é descarregada e volta logo, a engine pode devolver o mesmo objeto. Não conte com valor inicial em campo que não está no save.
- **Destruir no `EndPlay` errado.** Quem trata `RemovedFromWorld` como morte apaga meia fase quando o jogador anda.
- **Jogador que cai pelo chão ao carregar.** No World Partition, a célula do destino ainda não chegou. O código segura o corpo até `IsStreamingCompleted`, e o item largado também.
- **A mesma sala duas vezes.** Na *Level Instance* embutida, cada cópia tem o GUID da instância. Na que carrega como nível à parte (*Standalone*, mapa sem World Partition, sala que você carrega por streaming), as cópias trazem o mesmo identificador no jogo empacotado, e no editor não. O componente mistura nele o lugar em que a sala foi posta. Mudou a sala de lugar em uma atualização? Ela volta ao começo.
- **Mudança de fase que não chega a quem já jogou.** Quem já passou pelo baú tem 50 moedas no save, e continua com 50 depois que você mudar a fase para 80. Para levar a mudança, use a versão.
- **`SaveGameToSlot` no meio da ação** engasga, e em algumas plataformas pode reprovar na certificação, segundo a Epic. Use a assíncrona.
- **Slot gravado por cima sem perguntar.** `Comecar` em um slot ocupado apaga a partida dele na primeira gravação. A pergunta é da interface.

## Skills vizinhas

`save-system` protege o arquivo: um cabeçalho dela, copiado para a mesma pasta, basta. `unreal-workflow` tem os comandos de compilar, testar e empacotar. `game-architecture` separa estado e cena. `enemy-ai` decide o que o inimigo faz ao voltar. `ci-builds` roda os saves antigos a cada mudança.

Fontes, abertas em 30/12/2026: [salvar e carregar](https://dev.epicgames.com/documentation/en-us/unreal-engine/saving-and-loading-your-game-in-unreal-engine), [`AsyncSaveGameToSlot`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UGameplayStatics/AsyncSaveGameToSlot), [`SaveGameToMemory`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UGameplayStatics/SaveGameToMemory) (a marca `SaveGame` não é conferida), [`ISaveGameSystem`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ISaveGameSystem) (ordem das gravações e lista de slots), [`ULocalPlayerSaveGame`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ULocalPlayerSaveGame), [especificadores de `UPROPERTY`](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-uproperties), [`FArchiveState`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FArchiveState) (`ArNoDelta`), [`EEndPlayReason`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/EEndPlayReason__Type), [ciclo de vida do ator](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-actor-lifecycle), [`AActor`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/AActor) (GUID só no editor), [subsistemas](https://dev.epicgames.com/documentation/en-us/unreal-engine/programming-subsystems-in-unreal-engine), [World Partition](https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine), [Level Instance](https://dev.epicgames.com/documentation/en-us/unreal-engine/level-instancing-in-unreal-engine) (*Embedded* e *Standalone*) e [criar atores](https://dev.epicgames.com/documentation/en-us/unreal-engine/spawning-actors-in-unreal-engine) (o nível de quem tem `Owner`). São conhecimento da área, sem página que diga: a ordem entre o `BeginPlay` do componente e o do ator, a troca do GUID ao duplicar, a marca `SaveGame` nos campos de dentro da `USTRUCT` e o nome da célula mudar no cozimento.
