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
    Seguir.Tela = 2.f * Distancia * FMath::Tan(FMath::DegreesToRadians(DesiredView.FOV) * 0.5f); // o que a câmera mostra no plano do personagem
    Seguir.Corte = 2.f * Seguir.Tela;
    Seguir.VelocidadeMaxima = Dono->GetCharacterMovement()->MaxWalkSpeed;
    const FVector2D Onde = Seguir.Passo(FVector2D(Alvo.Y, Alvo.Z), Dono->GetVelocity().Y, Dono->GetCharacterMovement()->IsMovingOnGround(), DeltaTime);
    DesiredView.Location = FVector(Alvo.X - Distancia, FMath::Clamp(Onde.X, Min.X, Max.X), FMath::Clamp(Onde.Y, Min.Y, Max.Y));
    DesiredView.Rotation = FRotator::ZeroRotator;
}
// fim: lado-corpo
