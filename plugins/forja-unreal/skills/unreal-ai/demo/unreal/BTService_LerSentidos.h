// trecho: servico-cabecalho
#pragma once
#include "CoreMinimal.h"
#include "BehaviorTree/BTService.h"
#include "BTService_LerSentidos.generated.h"

/** Copia o que o ControladorComSentidos sabe para o Blackboard. Ponha no Selector da raiz. */
UCLASS()
class UBTService_LerSentidos : public UBTService
{
    GENERATED_BODY()
public:
    UBTService_LerSentidos();
    virtual void InitializeFromAsset(UBehaviorTree& Asset) override;

    UPROPERTY(EditAnywhere, Category = "Chaves") FBlackboardKeySelector Conhecimento;
    UPROPERTY(EditAnywhere, Category = "Chaves") FBlackboardKeySelector Alvo;
    UPROPERTY(EditAnywhere, Category = "Chaves") FBlackboardKeySelector Lugar;
    UPROPERTY(EditAnywhere, Category = "Chaves") FBlackboardKeySelector NoAlcance;

protected:
    virtual void TickNode(UBehaviorTreeComponent& Arvore, uint8* Memoria, float Dt) override;
};
// fim: servico-cabecalho
