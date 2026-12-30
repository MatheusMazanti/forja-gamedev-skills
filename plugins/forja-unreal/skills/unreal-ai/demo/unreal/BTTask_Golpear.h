// trecho: tarefa-cabecalho
#pragma once
#include "CoreMinimal.h"
#include "BehaviorTree/BTTaskNode.h"
#include "BTTask_Golpear.generated.h"

/** Bate em quem está na chave Alvo e termina quando o descanso acaba. */
UCLASS()
class UBTTask_Golpear : public UBTTaskNode
{
    GENERATED_BODY()
public:
    UBTTask_Golpear();
    virtual void InitializeFromAsset(UBehaviorTree& Asset) override;
    virtual EBTNodeResult::Type ExecuteTask(UBehaviorTreeComponent& Arvore, uint8* Memoria) override;

    UPROPERTY(EditAnywhere, Category = "Chaves") FBlackboardKeySelector Alvo;

protected:
    virtual void TickTask(UBehaviorTreeComponent& Arvore, uint8* Memoria, float Dt) override;
    virtual void OnTaskFinished(UBehaviorTreeComponent& Arvore, uint8* Memoria, EBTNodeResult::Type Resultado) override;
};
// fim: tarefa-cabecalho
