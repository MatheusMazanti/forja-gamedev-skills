// trecho: interpolado-corpo
#include "ObjetoInterpolado.h"
#include "Engine/World.h"
#include "GameFramework/GameStateBase.h"
#include "Net/UnrealNetwork.h"

AObjetoInterpolado::AObjetoInterpolado()
{
    PrimaryActorTick.bCanEverTick = true;
    PrimaryActorTick.TickGroup = TG_PostPhysics;
    bReplicates = true;
    SetReplicateMovement(false); // o da engine escreveria por cima, sem suavizar
    SetNetUpdateFrequency(30.f);
}

void AObjetoInterpolado::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(AObjetoInterpolado, Noticia);
}

void AObjetoInterpolado::OnRep_Noticia() { Linha.Anotar({Noticia.Quando, Noticia.Onde, Noticia.Giro}); }

void AObjetoInterpolado::Tick(float Dt)
{
    Super::Tick(Dt);
    const AGameStateBase* Quadro = GetWorld()->GetGameState();
    if (!Quadro) { return; }
    const double Agora = Quadro->GetServerWorldTimeSeconds();
    if (HasAuthority())
    {
        const FVector Onde = GetActorLocation(); const float Giro = static_cast<float>(GetActorRotation().Yaw);
        if (Onde.Equals(Noticia.Onde, 0.1) && FMath::IsNearlyEqual(Giro, Noticia.Giro, 0.1f)) { return; } // parado não gasta rede
        Noticia.Quando = Agora; Noticia.Onde = Onde; Noticia.Giro = Giro;
    }
    else if (!Linha.Vazia())
    {
        const FInstante La = Linha.Em(Agora - Atraso);
        SetActorLocationAndRotation(La.Onde, FRotator(0., La.Giro, 0.));
    }
}
// fim: interpolado-corpo
