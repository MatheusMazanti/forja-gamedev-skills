// trecho: veiculo-corpo
#include "CameraDeVeiculo.h"
#include "Engine/HitResult.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"

void UCameraDeVeiculo::GetCameraView(float DeltaTime, FMinimalViewInfo& DesiredView)
{
    Super::GetCameraView(DeltaTime, DesiredView);
    const AActor* Dono = GetOwner();
    const FVector Alvo = Dono->GetActorLocation();
    const double Giro = Dono->GetActorRotation().Yaw;
    if (bCortar) { Seguir.Iniciar(Giro); Braco = FBracoDaCamera(); bCortar = false; }
    Seguir.Passo(Alvo, Giro, Dono->GetVelocity(), DeltaTime);

    const FVector Origem = Alvo + FVector(0., 0., Centro), Ate = Seguir.Posicao - Origem;
    FHitResult Parede;
    const FCollisionQueryParams Opcoes(TEXT("CameraDeVeiculo"), false, Dono); // o próprio veículo não conta
    const bool bBateu = GetWorld()->SweepSingleByChannel(Parede, Origem, Seguir.Posicao, FQuat::Identity, ECC_Camera, FCollisionShape::MakeSphere(Raio), Opcoes);

    DesiredView.Location = Origem + Ate.GetSafeNormal() * Braco.Passo(Ate.Size(), bBateu ? static_cast<double>(Parede.Distance) : Ate.Size(), DeltaTime);
    DesiredView.Rotation = (Seguir.Mira - DesiredView.Location).Rotation();
    DesiredView.FOV = static_cast<float>(FPerseguicaoDoVeiculo::Horizontal(Seguir.Fov, DesiredView.AspectRatio));
}
// fim: veiculo-corpo
