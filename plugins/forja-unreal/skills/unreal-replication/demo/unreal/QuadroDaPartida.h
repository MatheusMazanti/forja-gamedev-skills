// trecho: quadro
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameStateBase.h"
#include "QuadroDaPartida.generated.h"

/** O que todos precisam saber da partida. O cronômetro viaja uma vez só: a hora em que acaba, no relógio do servidor. */
UCLASS()
class AQuadroDaPartida : public AGameStateBase
{
    GENERATED_BODY()
public:
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
    UFUNCTION(BlueprintPure, Category = "Partida") float Restam() const { return static_cast<float>(FMath::Max(0., AcabaEm - GetServerWorldTimeSeconds())); }

    UPROPERTY(Replicated) double AcabaEm = 0.;
};
// fim: quadro
