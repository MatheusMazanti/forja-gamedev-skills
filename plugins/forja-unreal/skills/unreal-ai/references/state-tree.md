# State Tree em C++

**Prova:** compila; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9. Precisa dos arquivos de [base.md](base.md).

Ligue os plugins *StateTree* e *GameplayStateTree* em *Edit → Plugins* e reinicie. No `<SeuJogo>.Build.cs`, some `StateTreeModule` e `GameplayStateTreeModule` aos módulos da base.

## Tarefa: golpear

A tarefa é uma `struct` sem estado, e por isso as funções são `const`. O que é de cada inimigo fica nos dados da instância. A categoria do campo diz quem o preenche: *Context* vem sozinho, *Input* precisa de uma ligação, *Parameter* é digitado, *Output* pode ser lido pelas tarefas seguintes do mesmo estado e pelos estados filhos. Um estado irmão não o vê.

```cpp demo/unreal/TarefaDeGolpe.h#tarefa-cabecalho
#pragma once
#include "CoreMinimal.h"
#include "Tasks/StateTreeAITask.h"
#include "TarefaDeGolpe.generated.h"

class AAIController;

/** O que é de cada inimigo mora aqui, e não na tarefa: ela é uma só para todos. */
USTRUCT()
struct FTarefaDeGolpeDados
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, Category = "Context") TObjectPtr<AAIController> Controlador; // Context: a State Tree preenche sozinha
    UPROPERTY(EditAnywhere, Category = "Input") TObjectPtr<AActor> Alvo;                 // Input: ligue a Alvo do controlador
};

/** Bate no Alvo e termina quando o descanso acaba. */
USTRUCT(meta = (DisplayName = "Golpear", Category = "Forja"))
struct FTarefaDeGolpe : public FStateTreeAIActionTaskBase
{
    GENERATED_BODY()
    using FInstanceDataType = FTarefaDeGolpeDados;

    virtual const UStruct* GetInstanceDataType() const override { return TBaseStructure<FInstanceDataType>::Get(); }
    virtual EStateTreeRunStatus EnterState(FStateTreeExecutionContext& Contexto, const FStateTreeTransitionResult& Transicao) const override;
    virtual EStateTreeRunStatus Tick(FStateTreeExecutionContext& Contexto, const float Dt) const override;
    virtual void ExitState(FStateTreeExecutionContext& Contexto, const FStateTreeTransitionResult& Transicao) const override;
};
```

```cpp demo/unreal/TarefaDeGolpe.cpp#tarefa
#include "TarefaDeGolpe.h"
#include "AIController.h"
#include "ComponenteDeGolpe.h"
#include "GameFramework/Pawn.h"
#include "StateTreeExecutionContext.h"

namespace BatendoNaStateTree
{
    static UComponenteDeGolpe* Golpe(const FTarefaDeGolpeDados& Dados)
    {
        const APawn* Corpo = Dados.Controlador ? Dados.Controlador->GetPawn() : nullptr;
        return Corpo ? Corpo->FindComponentByClass<UComponenteDeGolpe>() : nullptr;
    }
}

EStateTreeRunStatus FTarefaDeGolpe::EnterState(FStateTreeExecutionContext& Contexto, const FStateTreeTransitionResult& Transicao) const
{
    const FInstanceDataType& Dados = Contexto.GetInstanceData(*this);
    UComponenteDeGolpe* Golpe = BatendoNaStateTree::Golpe(Dados);
    if (!Golpe) { return EStateTreeRunStatus::Failed; }
    Dados.Controlador->StopMovement();
    return Golpe->Comecar(Dados.Alvo) ? EStateTreeRunStatus::Running : EStateTreeRunStatus::Failed;
}

EStateTreeRunStatus FTarefaDeGolpe::Tick(FStateTreeExecutionContext& Contexto, const float Dt) const
{
    const UComponenteDeGolpe* Golpe = BatendoNaStateTree::Golpe(Contexto.GetInstanceData(*this));
    return Golpe && Golpe->Batendo() ? EStateTreeRunStatus::Running : EStateTreeRunStatus::Succeeded;
}

/** Roda no fim e também quando uma transição tira o inimigo deste estado. Se há uma vez do grupo, solte-a aqui. */
void FTarefaDeGolpe::ExitState(FStateTreeExecutionContext& Contexto, const FStateTreeTransitionResult& Transicao) const
{
    if (UComponenteDeGolpe* Golpe = BatendoNaStateTree::Golpe(Contexto.GetInstanceData(*this))) { Golpe->Cancelar(); }
}
```

## O asset

1. *Content Drawer → Add → Artificial Intelligence → State Tree*, com o esquema *StateTree AI Component*. Com outro esquema, o asset não aparece na lista do componente, e as tarefas de IA não aparecem na árvore.
2. No asset, em *Schema*, escolha o Blueprint do `ControladorComSentidos` como classe do controlador e o do inimigo como *Context Actor Class*. É o que faz os campos deles aparecerem nas ligações.
3. No Blueprint do controlador, adicione o componente *State Tree AI* e escolha o asset. Deixe *Arvore* vazio.
4. No estado *Ronda*, em *Parameters*, crie `PontoDaRonda`, do tipo *Vector*. É por ele que a consulta de um filho chega ao outro: ligue o resultado de *Run Env Query* a esse parâmetro, e o *Destination* do *Move To* também.

Monte os estados. As condições leem os campos do controlador direto, sem *Blackboard*:

```text
Raiz
├─ Golpear      entra se bNoAlcance                         tarefa: Golpear (Alvo ← Controlador.Alvo)
│                                                           On State Completed → Raiz
├─ Perseguir    entra se Conhecimento = Certeza             tarefa: Move To (Destination ← Controlador.Lugar, Track Moving Goal)
│                                                           On Tick, se bNoAlcance → Golpear
│                                                           On Tick, se Conhecimento ≠ Certeza → Raiz
│                                                           On State Completed → Raiz
├─ Conferir     entra se Conhecimento = Suspeita            On Tick, se Conhecimento ≠ Suspeita → Raiz
│   ├─ Ir       tarefa: Move To (Controlador.Lugar)         On State Completed → Next State
│   └─ Olhar    tarefa: Delay 3 s                           On State Completed → Raiz
└─ Ronda        parâmetro: PontoDaRonda                     On Tick, se Conhecimento ≠ Nada → Raiz
    ├─ Escolher tarefa: Run Env Query (→ PontoDaRonda)      On State Completed → Next State
    ├─ Andar    tarefa: Move To (← PontoDaRonda)            On State Completed → Next State
    └─ Esperar  tarefa: Delay 2 s                           On State Completed → Raiz
```

- **Condições:** *Enum Compare* para `Conhecimento` e *Bool Compare* para `bNoAlcance`.
- **Transição no pai vale para os filhos.** É por isso que a de *Conferir* e a de *Ronda* ficam no estado de cima.
- **Todas as tarefas de um estado rodam juntas,** e a primeira que termina dispara a transição. Um `Delay` ao lado de um `Move To` corta a caminhada: use estados filhos, um depois do outro.
- **Não ponha `On Tick` em *Golpear*.** Sem transição constante, o golpe vai até o fim do descanso, como deve.
- **Poucos campos bastam** porque o controlador já resumiu os sentidos. Se uma condição precisa de conta, faça a conta no controlador.

## Variação sem mais estados

O seletor de um estado pai pode ser aleatório, ou por utilidade: cada filho dá uma nota de 0 a 1, e o maior ganha. Serve para um chefe escolher entre três golpes conforme a distância e a vida, sem uma transição para cada par.

## Conferir no editor

- Abra o asset com o jogo rodando, em *Window → Debugger*: a linha do tempo mostra os estados, e você volta quadro a quadro.
- Clique com o botão direito em um estado e escolha *Break on Enter*.
- Em uma condição, *Force True* testa o caminho sem precisar reproduzir a situação.

## O que costuma travar

| Sintoma | Causa |
|---|---|
| a State Tree não começa | plugin desligado, esquema errado, ou o controlador ainda sem corpo quando ela partiu. No último caso, desligue *Start Logic Automatically* no componente e chame `StartLogic()` no fim de `OnPossess` |
| a tarefa em C++ não aparece na lista | falta `GENERATED_BODY()`, o módulo no `Build.cs`, ou recompilar com o editor fechado: `USTRUCT` nova não entra por *Live Coding* |
| o campo não pega o valor | categoria errada: precisa ser *Input*, com a ligação feita |
| entra e sai do estado sem parar | a tarefa termina na hora. Devolva `Running` em `EnterState` |
| todos os inimigos fazem igual | estado guardado em membro da tarefa, e não nos dados da instância |

Fontes, abertas em 30/12/2026: [visão geral](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-state-tree-in-unreal-engine), [guia rápido](https://dev.epicgames.com/documentation/en-us/unreal-engine/statetree-quick-start-guide), [ligações entre estados na tarefa *Run Env Query*](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/GameplayStateTreeModule/FStateTreeRunEnvQueryTask), [seletores](https://dev.epicgames.com/documentation/en-us/unreal-engine/statetree-selectors-overview), [depurador](https://dev.epicgames.com/documentation/en-us/unreal-engine/statetree-debugger-quick-start-guide), [FStateTreeTaskBase](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/StateTreeModule/FStateTreeTaskBase), [UStateTreeAIComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/GameplayStateTreeModule/UStateTreeAIComponent) e [FStateTreeMoveToTaskInstanceData](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/GameplayStateTreeModule/FStateTreeMoveToTaskInstanceData). A tabela do que trava é prática da área.
