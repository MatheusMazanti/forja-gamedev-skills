// trecho: movimento
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "ContaDoPulo.h"
#include "MovimentoComPulo.generated.h"

/** A gravidade depende só da velocidade: menor na subida, maior na queda. Não precisa de Tick. */
UCLASS()
class UMovimentoComPulo : public UCharacterMovementComponent
{
    GENERATED_BODY()
public:
    FContaDoPulo Conta;
    virtual float GetGravityZ() const override { return -Conta.GravidadeDe(static_cast<float>(Velocity.Z)); }
};
// fim: movimento
