# Escolher onde ficar: EQS e Smart Objects

**Prova:** compila; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9. Precisa dos arquivos de [base.md](base.md).

O *Environment Query System* gera pontos, reprova os que não servem e dá nota aos que sobram. Use para "de onde eu atiro nele", "onde me escondo" e "qual vida está mais perto". Para "vá até ele", basta `Move To`.

## O contexto em C++

De fábrica, a consulta só sabe onde está quem pergunta. Isto ensina a ela o último lugar conhecido do alvo, e não o verdadeiro:

```cpp demo/unreal/EnvQueryContext_Lugar.h#contexto-cabecalho
#pragma once
#include "CoreMinimal.h"
#include "EnvironmentQuery/EnvQueryContext.h"
#include "EnvQueryContext_Lugar.generated.h"

/** O último lugar conhecido do alvo, para centrar pontos em volta dele e medir distância e visão. */
UCLASS()
class UEnvQueryContext_Lugar : public UEnvQueryContext
{
    GENERATED_BODY()
public:
    virtual void ProvideContext(FEnvQueryInstance& Consulta, FEnvQueryContextData& Dados) const override;
};
```

```cpp demo/unreal/EnvQueryContext_Lugar.cpp#contexto
#include "EnvQueryContext_Lugar.h"
#include "ControladorComSentidos.h"
#include "EnvironmentQuery/Items/EnvQueryItemType_Point.h"
#include "GameFramework/Pawn.h"

void UEnvQueryContext_Lugar::ProvideContext(FEnvQueryInstance& Consulta, FEnvQueryContextData& Dados) const
{
    UObject* Quem = Consulta.Owner.Get(); // o corpo, na maioria das vezes; o controlador, se você consultou por ele
    const APawn* Corpo = Cast<APawn>(Quem);
    const AControladorComSentidos* Mente = Corpo ? Cast<AControladorComSentidos>(Corpo->GetController()) : Cast<AControladorComSentidos>(Quem);
    if (Mente) { UEnvQueryItemType_Point::SetContextHelper(Dados, Mente->Lugar); } // sem controlador, a consulta falha, que é o certo
}
```

## Três consultas prontas

Se *Environment Query* não aparece em *Add → Artificial Intelligence*, ligue *Environment Query Editor* em *Edit → Plugins*. Só o gerador mais à esquerda da raiz é usado.

| Para | Gerador | Testes |
|---|---|---|
| **atirar** | *Points: Donut*, centro em `EnvQueryContext_Lugar`, de 500 a 900 cm, 2 anéis de 12 pontos | *Trace* até `EnvQueryContext_Lugar`, só passa quem **vê**. *Distance* ao *Querier*, nota maior para o mais perto |
| **se esconder** | *Points: Pathing Grid*, em volta do *Querier*, *Grid Half Size* 1000 e *Space Between* 150 | *Trace* até `EnvQueryContext_Lugar`, só passa quem **não vê**. *Distance* ao *Querier*, mais perto ganha |
| **rondar** | *Points: Pathing Grid*, em volta do *Querier*, *Grid Half Size* 1200 e *Space Between* 300 | nenhum, com *Run Mode* em *Single Random Item from Best 25%* |

- *Trace* mede do chão: suba a altura do item e a do contexto para uns 60 cm, senão qualquer meio-fio tapa.
- Ligue a projeção no navmesh no gerador: sem ela, o ponto cai dentro da parede.
- Na Behavior Tree, *Run EQS Query* escreve na chave que você escolher. Na State Tree, a tarefa é *Run Env Query*.
- **Para cercar sem amontoar,** use *Single Random Item from Best 25%*, ou cada um escolhe o mesmo melhor ponto.

## Quanto custa

Cada ponto que passa por *Trace* é um raio, e *Pathfinding* é um caminho inteiro. Ponha *Distance* junto: a engine roda antes os testes que reprovam. 24 pontos com um *Trace*, a cada 0,5 s ou mais, é um bom começo para um grupo pequeno (ponto de partida). Nunca consulte em todo quadro.

## Conferir no editor

- Ponha um *EQS Testing Pawn* na fase e escolha a consulta: os pontos aparecem sem rodar o jogo, com a nota. Ele não tem `ControladorComSentidos`, então troque o contexto por *EnvQueryContext_Querier* enquanto ajusta.
- Com o jogo rodando, `EnableGDT` e `3` no teclado numérico: verde passou, azul foi reprovado.

## Smart Objects

Um *Smart Object* é um lugar que se usa e se reserva: o banco, a torreta, a fogueira onde o guarda se aquece. Ele diz onde ficar e quem já está lá. Não diz o que fazer: a documentação avisa que ele não tem lógica nenhuma, e cada um que usa traz a sua.

| Vale a pena | Não vale |
|---|---|
| vários NPCs disputam os mesmos lugares, e dois sentam na mesma cadeira | um guarda com uma cadeira: use um *Target Point* |
| os lugares são muitos, e o NPC procura o mais perto que esteja livre, por *Gameplay Tag* | posição de combate, que muda com o alvo: use EQS |
| designer enche a cidade de lugares sem tocar na IA | |

Caminho: ligue o plugin *SmartObjects*, crie um *Smart Object Definition* com os *slots*, ponha o componente *SmartObject* no objeto, e procure, reserve, ande e use em estados seguidos de uma State Tree. Solte a reserva também quando o NPC é interrompido ou morre: lugar reservado por morto fica ocupado para sempre.

Fontes, abertas em 30/12/2026: [EQS, visão geral](https://dev.epicgames.com/documentation/en-us/unreal-engine/environment-query-system-overview-in-unreal-engine), [guia de uso](https://dev.epicgames.com/documentation/en-us/unreal-engine/environment-query-system-user-guide-in-unreal-engine), [geradores](https://dev.epicgames.com/documentation/en-us/unreal-engine/eqs-node-reference-generators-in-unreal-engine), [contextos](https://dev.epicgames.com/documentation/en-us/unreal-engine/eqs-node-reference-contexts-in-unreal-engine), [EQS Testing Pawn](https://dev.epicgames.com/documentation/en-us/unreal-engine/environment-query-testing-pawn-in-unreal-engine) e [Smart Objects](https://dev.epicgames.com/documentation/en-us/unreal-engine/smart-objects-in-unreal-engine-overview). Distâncias, passos e custos são pontos de partida.
