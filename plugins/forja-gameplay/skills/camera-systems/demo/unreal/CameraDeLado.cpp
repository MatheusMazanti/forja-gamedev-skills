// trecho: lado-corpo
#include "CameraDeLado.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"

void UCameraDeLado::GetCameraView(float DeltaTime, FMinimalViewInfo& DesiredView)
{
    Super::GetCameraView(DeltaTime, DesiredView);
    const ACharacter* Dono = Cast<ACharacter>(GetOwner());
    if (!Dono) { return; }
    const FVector Alvo = Dono->GetActorLocation();
    const FVector2D Onde = Seguir.Passo(FVector2D(Alvo.Y, Alvo.Z), Dono->GetVelocity().Y, Dono->GetCharacterMovement()->IsMovingOnGround(), DeltaTime);
    DesiredView.Location = FVector(Alvo.X - Distancia, FMath::Clamp(Onde.X, Min.X, Max.X), FMath::Clamp(Onde.Y, Min.Y, Max.Y));
    DesiredView.Rotation = FRotator::ZeroRotator;
}
// fim: lado-corpo
