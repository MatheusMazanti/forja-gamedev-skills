// trecho: movimento-corpo
#include "MovimentoComPulo.h"
#include "GameFramework/Character.h"

FVector UMovimentoComPulo::NewFallVelocity(const FVector& InitialVelocity, const FVector& Gravity, float DeltaTime) const
{
    FVector Nova = Super::NewFallVelocity(InitialVelocity, Gravity, DeltaTime);
    Nova.Z = FMath::Max(Nova.Z, static_cast<double>(-Conta.QuedaMaxima));
    return Nova;
}

void UMovimentoComPulo::CalcVelocity(float DeltaTime, float Friction, bool bFluid, float BrakingDeceleration)
{
    const ACharacter* Dono = GetCharacterOwner();
    const bool bPeloCaminho = !GetLastUpdateRequestedVelocity().IsZero(); // clicar para andar: o navmesh pede velocidade, e não aceleração
    if (!Dono || !Dono->IsPlayerControlled() || bPeloCaminho || !IsMovingOnGround()) // no ar, na IA e no caminho do navmesh, vale a conta da engine
    {
        Super::CalcVelocity(DeltaTime, Friction, bFluid, BrakingDeceleration);
        return;
    }
    const FVector Alvo = GetCurrentAcceleration().GetSafeNormal() * (GetMaxSpeed() * ComputeAnalogInputModifier()); // meio analógico, meia velocidade
    Velocity = Corrida.Passo(Velocity, Alvo, GetMaxSpeed(), DeltaTime);
}
// fim: movimento-corpo
