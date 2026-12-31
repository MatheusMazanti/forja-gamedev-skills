// trecho: movimento
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "ContaDaCorrida.h"
#include "ContaDoPulo.h"
#include "MovimentoComPulo.generated.h"

/** O movimento da engine com as nossas contas nos três pontos em que ele pergunta: gravidade, queda e velocidade no chão. */
UCLASS()
class UMovimentoComPulo : public UCharacterMovementComponent
{
    GENERATED_BODY()
public:
    FContaDoPulo Conta;
    FContaDaCorrida Corrida;

    virtual float GetGravityZ() const override { return -Conta.GravidadeDe(static_cast<float>(Velocity.Z)); }
    virtual FVector NewFallVelocity(const FVector& InitialVelocity, const FVector& Gravity, float DeltaTime) const override;
    virtual void CalcVelocity(float DeltaTime, float Friction, bool bFluid, float BrakingDeceleration) override;
};
// fim: movimento
