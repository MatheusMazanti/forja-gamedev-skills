// trecho: alvo-corpo
#include "AlvoDeImpacto.h"
#include "Components/MeshComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/World.h"
#include "GameFramework/Character.h"

UAlvoDeImpacto::UAlvoDeImpacto()
{
    PrimaryComponentTick.bCanEverTick = true;
    PrimaryComponentTick.bStartWithTickEnabled = false; // só trabalha depois de apanhar
}

void UAlvoDeImpacto::BeginPlay()
{
    Super::BeginPlay();
    const ACharacter* Personagem = Cast<ACharacter>(GetOwner());
    if (Personagem) { Visual = Personagem->GetMesh(); } // a origem da malha do personagem fica no pé: ele achata para o chão
    else { Visual = GetOwner()->FindComponentByClass<UMeshComponent>(); }
    if (Visual) { Escala = Visual->GetRelativeScale3D(); }
}

void UAlvoDeImpacto::Achatar(float Chute)
{
    if (!Visual) { return; }
    Mola.Chutar(Chute);
    SetComponentTickEnabled(true);
}

void UAlvoDeImpacto::TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction)
{
    Super::TickComponent(DeltaTime, TickType, ThisTickFunction);
    const FVector S = Mola.Passo(FMath::Min(GetWorld()->DeltaRealTimeSeconds, 0.1f));
    const bool bParou = Mola.Parada();
    Visual->SetRelativeScale3D(bParou ? Escala : FVector(Escala.X * S.X, Escala.Y * S.Y, Escala.Z * S.Z));
    if (bParou) { SetComponentTickEnabled(false); }
}
// fim: alvo-corpo
