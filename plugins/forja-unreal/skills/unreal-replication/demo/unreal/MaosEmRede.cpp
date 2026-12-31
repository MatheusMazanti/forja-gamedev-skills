// trecho: maos-corpo
#include "MaosEmRede.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "ObjetoDeUso.h"
#include "VidaEmRede.h"

UMaosEmRede::UMaosEmRede() { SetIsReplicatedByDefault(true); }

AObjetoDeUso* UMaosEmRede::NaFrente() const
{
    const APawn* Corpo = Cast<APawn>(GetOwner());
    if (!Corpo) { return nullptr; }
    const FVector Olhos = Corpo->GetPawnViewLocation();
    FHitResult Toque;
    GetWorld()->SweepSingleByChannel(Toque, Olhos, Olhos + Corpo->GetControlRotation().Vector() * 250., FQuat::Identity, ECC_Visibility, FCollisionShape::MakeSphere(20.f), FCollisionQueryParams(TEXT("Usar"), false, Corpo));
    return Cast<AObjetoDeUso>(Toque.GetActor());
}

void UMaosEmRede::Usar()
{
    AObjetoDeUso* Objeto = NaFrente();
    if (Objeto && Ritmo.Passa(GetWorld()->GetTimeSeconds())) { ServerUsar(Objeto); }
}

void UMaosEmRede::ServerUsar_Implementation(AObjetoDeUso* Objeto)
{
    APawn* Corpo = Cast<APawn>(GetOwner());
    if (!Corpo || !IsValid(Objeto) || UVidaEmRede::Morto(Corpo)) { return; } // o que outro jogador acabou de pegar chega nulo
    if (!FDistanciaPermitida().Vale(Corpo->GetDistanceTo(Objeto), Objeto->Alcance, Corpo->GetVelocity().Size())) { return; }
    if (RitmoNoServidor.Passa(GetWorld()->GetTimeSeconds())) { Objeto->Usar(Corpo); }
}
// fim: maos-corpo
