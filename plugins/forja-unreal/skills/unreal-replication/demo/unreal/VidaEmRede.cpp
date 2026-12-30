// trecho: vida-corpo
#include "VidaEmRede.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "ModoDaPartida.h"
#include "Net/UnrealNetwork.h"

UVidaEmRede::UVidaEmRede() { SetIsReplicatedByDefault(true); }

void UVidaEmRede::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(UVidaEmRede, Vida);
}

void UVidaEmRede::BeginPlay()
{
    Super::BeginPlay();
    if (!GetOwner()->HasAuthority()) { return; }
    NasceuEm = GetWorld()->GetTimeSeconds();
    GetOwner()->OnTakeAnyDamage.AddDynamic(this, &UVidaEmRede::AoLevarDano); // ApplyDamage e ApplyPointDamage chegam aqui
}

bool UVidaEmRede::Morto(const AActor* Quem)
{
    const UVidaEmRede* Dele = Quem ? Quem->FindComponentByClass<UVidaEmRede>() : nullptr;
    return Dele && Dele->Vida <= 0.f;
}

void UVidaEmRede::AoLevarDano(AActor* Ferido, float Dano, const UDamageType* Tipo, AController* Quem, AActor* Causa)
{
    const float Antes = Vida;
    Vida = Regra.Ferir(Vida, Dano, GetWorld()->GetTimeSeconds() - NasceuEm);
    if (Vida == Antes) { return; }
    OnRep_Vida(Antes); // o OnRep não roda no servidor: sem esta linha, quem hospeda não vê ninguém cair
    const APawn* Corpo = Cast<APawn>(GetOwner());
    AModoDaPartida* Modo = GetWorld()->GetAuthGameMode<AModoDaPartida>();
    if (Corpo && Modo && FRegraDeVida::MorreuAgora(Antes, Vida)) { Modo->Morreu(Corpo->GetController(), Quem); }
}

void UVidaEmRede::Curar(float Quanto)
{
    const float Antes = Vida;
    Vida = Regra.Curar(Vida, Quanto);
    if (Vida != Antes) { OnRep_Vida(Antes); }
}

void UVidaEmRede::OnRep_Vida(float Antes) { AoMudar.Broadcast(Vida, Antes); }
// fim: vida-corpo
