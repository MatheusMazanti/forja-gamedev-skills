// trecho: tarefa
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
// fim: tarefa
