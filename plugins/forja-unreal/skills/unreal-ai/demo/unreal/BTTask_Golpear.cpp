// trecho: tarefa
#include "BTTask_Golpear.h"
#include "AIController.h"
#include "BehaviorTree/BlackboardComponent.h"
#include "BehaviorTree/BlackboardData.h"
#include "ComponenteDeGolpe.h"
#include "GameFramework/Pawn.h"

namespace BatendoNaArvore
{
    static UComponenteDeGolpe* Golpe(const UBehaviorTreeComponent& Arvore)
    {
        const AAIController* Mente = Arvore.GetAIOwner();
        const APawn* Corpo = Mente ? Mente->GetPawn() : nullptr;
        return Corpo ? Corpo->FindComponentByClass<UComponenteDeGolpe>() : nullptr;
    }
}

UBTTask_Golpear::UBTTask_Golpear()
{
    NodeName = TEXT("Golpear");
    INIT_TASK_NODE_NOTIFY_FLAGS(); // sem isto, TickTask e OnTaskFinished não são chamados, e a árvore trava aqui
    Alvo.AddObjectFilter(this, GET_MEMBER_NAME_CHECKED(UBTTask_Golpear, Alvo), AActor::StaticClass());
    Alvo.SelectedKeyName = TEXT("Alvo");
}

void UBTTask_Golpear::InitializeFromAsset(UBehaviorTree& Asset)
{
    Super::InitializeFromAsset(Asset);
    if (const UBlackboardData* Quadro = GetBlackboardAsset()) { Alvo.ResolveSelectedKey(*Quadro); }
}

EBTNodeResult::Type UBTTask_Golpear::ExecuteTask(UBehaviorTreeComponent& Arvore, uint8* Memoria)
{
    UComponenteDeGolpe* Golpe = BatendoNaArvore::Golpe(Arvore);
    const UBlackboardComponent* Quadro = Arvore.GetBlackboardComponent();
    if (!Golpe || !Quadro) { return EBTNodeResult::Failed; }
    Arvore.GetAIOwner()->StopMovement();
    return Golpe->Comecar(Cast<AActor>(Quadro->GetValueAsObject(Alvo.SelectedKeyName))) ? EBTNodeResult::InProgress : EBTNodeResult::Failed;
}

void UBTTask_Golpear::TickTask(UBehaviorTreeComponent& Arvore, uint8* Memoria, float Dt)
{
    const UComponenteDeGolpe* Golpe = BatendoNaArvore::Golpe(Arvore);
    if (!Golpe || !Golpe->Batendo()) { FinishLatentTask(Arvore, EBTNodeResult::Succeeded); }
}

/** Roda no fim e também quando a árvore interrompe a tarefa. Se há uma vez do grupo, solte-a aqui. */
void UBTTask_Golpear::OnTaskFinished(UBehaviorTreeComponent& Arvore, uint8* Memoria, EBTNodeResult::Type Resultado)
{
    if (UComponenteDeGolpe* Golpe = BatendoNaArvore::Golpe(Arvore)) { Golpe->Cancelar(); }
    Super::OnTaskFinished(Arvore, Memoria, Resultado);
}
// fim: tarefa
