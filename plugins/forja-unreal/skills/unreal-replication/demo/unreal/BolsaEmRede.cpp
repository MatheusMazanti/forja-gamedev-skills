// trecho: bolsa-corpo
#include "BolsaEmRede.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PlayerState.h"
#include "ItemEmRede.h"
#include "Net/UnrealNetwork.h"

// A engine cria o item onde mandarem, mesmo dentro da parede. O lugar livre vem daqui: à frente do corpo, antes do que houver no caminho, e no chão.
static FVector ChaoParaLargar(const APawn* Corpo)
{
    const FVector Centro = Corpo->GetActorLocation(), Frente = Centro + Corpo->GetActorForwardVector() * 80.;
    const FCollisionQueryParams Sem(TEXT("Largar"), false, Corpo);
    FHitResult Toque;
    const bool bBateu = Corpo->GetWorld()->SweepSingleByChannel(Toque, Centro, Frente, FQuat::Identity, ECC_Pawn, FCollisionShape::MakeSphere(20.f), Sem);
    const FVector Livre = bBateu ? FVector(Toque.Location) : Frente;
    for (const FVector& DeCima : {Livre, Centro}) // na beira de um buraco, cai aos pés de quem largou
    {
        if (Corpo->GetWorld()->LineTraceSingleByChannel(Toque, DeCima, DeCima - FVector(0., 0., 300.), ECC_Pawn, Sem)) { return Toque.ImpactPoint; }
    }
    return Centro;
}

UBolsaEmRede::UBolsaEmRede() { SetIsReplicatedByDefault(true); }

void UBolsaEmRede::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME_CONDITION(UBolsaEmRede, Lista, COND_OwnerOnly); // ninguém mais precisa saber, e quem espia a rede não descobre
}

void UBolsaEmRede::OnRep_Lista() { AoMudar.Broadcast(); }

void UBolsaEmRede::Mudou()
{
    AoMudar.Broadcast();         // o OnRep não roda no servidor, e quem hospeda também tem tela
    GetOwner()->ForceNetUpdate(); // o Player State é conferido poucas vezes por segundo
}

int32 UBolsaEmRede::Guardar(FName Tipo, int32 Quantos)
{
    if (!GetOwner()->HasAuthority()) { return Quantos; }
    const int32 Sobrou = Lista.Guardar(Tipo, Quantos, Pilha, Casas);
    if (Sobrou != Quantos) { Mudou(); }
    return Sobrou;
}

void UBolsaEmRede::CopiarDe(const UBolsaEmRede& Outra)
{
    Lista.CopiarDe(Outra.Lista);
    Mudou();
}

void UBolsaEmRede::Largar(int32 Casa, int32 Quantos) { ServerLargar(Casa, Quantos); }

void UBolsaEmRede::ServerLargar_Implementation(int32 Casa, int32 Quantos)
{
    const APlayerState* Jogador = Cast<APlayerState>(GetOwner());
    const APawn* Corpo = Jogador ? Jogador->GetPawn() : nullptr;
    const FItemDaBolsa* Item = Lista.Na(Casa);
    if (!Corpo || !Item || !NoChao) { return; }
    const FName Tipo = Item->Tipo; // Tirar pode apagar o item
    const int32 Saem = Lista.Tirar(Casa, Quantos);
    if (Saem == 0) { return; }
    AItemEmRede* Caido = GetWorld()->SpawnActor<AItemEmRede>(NoChao, ChaoParaLargar(Corpo), FRotator::ZeroRotator);
    if (Caido) { Caido->Encher(Tipo, Saem); } // antes do fim do quadro: já nasce certo nos clientes
    else { Lista.Guardar(Tipo, Saem, Pilha, Casas); } // só se o Blueprint do item recusar nascer encostado em algo: volta para a bolsa
    Mudou();
}
// fim: bolsa-corpo
