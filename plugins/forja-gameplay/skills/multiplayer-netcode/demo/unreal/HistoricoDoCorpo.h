// trecho: historico
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Engine/HitResult.h"
#include "LinhaDoTempo.h"
#include "HistoricoDoCorpo.generated.h"

/** Ponha em todo personagem que leva tiro. Só trabalha no servidor. */
UCLASS(ClassGroup = (Rede), meta = (BlueprintSpawnableComponent))
class UHistoricoDoCorpo : public UActorComponent
{
    GENERATED_BODY()
public:
    UHistoricoDoCorpo();
    virtual void TickComponent(float Dt, ELevelTick Tipo, FActorComponentTickFunction* Funcao) override;

    /** Em quem o tiro pega, com cada corpo onde o atirador o via. Viu é o GetServerWorldTimeSeconds da máquina dele. */
    static FHitResult Acertado(const UWorld* Mundo, const FVector& De, const FVector& Ate, double Viu, const AActor* Atirador);

protected:
    virtual void BeginPlay() override;

private:
    FLinhaDoTempo Linha;
};
// fim: historico
