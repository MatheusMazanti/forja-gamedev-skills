// trecho: historico-corpo
#include "HistoricoDoCorpo.h"
#include "Components/CapsuleComponent.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/Character.h"
#include "GameFramework/GameStateBase.h"
#include "TiroNoPassado.h"

UHistoricoDoCorpo::UHistoricoDoCorpo()
{
    PrimaryComponentTick.bCanEverTick = true;
    PrimaryComponentTick.TickGroup = TG_PostPhysics; // depois de todo mundo andar
}

void UHistoricoDoCorpo::BeginPlay()
{
    Super::BeginPlay();
    SetComponentTickEnabled(GetOwner()->HasAuthority());
}

void UHistoricoDoCorpo::TickComponent(float Dt, ELevelTick Tipo, FActorComponentTickFunction* Funcao)
{
    Super::TickComponent(Dt, Tipo, Funcao);
    if (const AGameStateBase* Quadro = GetWorld()->GetGameState()) { Linha.Anotar({Quadro->GetServerWorldTimeSeconds(), GetOwner()->GetActorLocation()}); }
}

FHitResult UHistoricoDoCorpo::Acertado(const UWorld* Mundo, const FVector& De, const FVector& Ate, double Viu, const AActor* Atirador)
{
    // Primeiro o cenário, que não volta no tempo. Personagem, de fábrica, não para um traço de Visibility.
    FHitResult Melhor;
    if (!Mundo->LineTraceSingleByChannel(Melhor, De, Ate, ECC_Visibility, FCollisionQueryParams(TEXT("NoPassado"), false, Atirador))) { Melhor.ImpactPoint = Ate; }
    const AGameStateBase* Quadro = Mundo->GetGameState();
    const double Instante = FTiroNoPassado().Instante(Viu, Quadro ? Quadro->GetServerWorldTimeSeconds() : 0.);

    for (TActorIterator<ACharacter> Corpo(Mundo); Corpo; ++Corpo)
    {
        const UHistoricoDoCorpo* Dele = *Corpo == Atirador ? nullptr : Corpo->FindComponentByClass<UHistoricoDoCorpo>();
        UCapsuleComponent* Capsula = Corpo->GetCapsuleComponent();
        if (!Dele || Dele->Linha.Vazia() || Capsula->GetCollisionEnabled() == ECollisionEnabled::NoCollision) { continue; } // sem colisão: já morreu
        FVector Ponto = FVector::ZeroVector;
        if (FTiroNoPassado::Toca(De, Melhor.ImpactPoint, Dele->Linha.Em(Instante).Onde, Capsula->GetScaledCapsuleRadius(), Capsula->GetScaledCapsuleHalfHeight(), Ponto))
        {
            Melhor = FHitResult(*Corpo, Capsula, Ponto, (De - Ate).GetSafeNormal()); // o próximo só vence se estiver na frente deste
        }
    }
    return Melhor;
}
// fim: historico-corpo
