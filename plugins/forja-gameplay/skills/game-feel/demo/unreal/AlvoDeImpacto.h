// trecho: alvo
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "ContasDoImpacto.h"
#include "AlvoDeImpacto.generated.h"

class USceneComponent;

/** Em quem apanha: esmaga e estica a malha. O colisor não muda de tamanho. */
UCLASS(ClassGroup = (Impacto), meta = (BlueprintSpawnableComponent))
class UAlvoDeImpacto : public UActorComponent
{
    GENERATED_BODY()
public:
    UAlvoDeImpacto();
    void Achatar(float Chute);
    virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

protected:
    virtual void BeginPlay() override;

private:
    UPROPERTY() TObjectPtr<USceneComponent> Visual;
    FMolaDeImpacto Mola;
    FVector Escala = FVector::OneVector;
};
// fim: alvo
