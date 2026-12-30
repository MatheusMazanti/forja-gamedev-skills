// trecho: bolsa-corpo
#include "BolsaEmRede.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PlayerState.h"
#include "ItemEmRede.h"
#include "Net/UnrealNetwork.h"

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
    AItemEmRede* Caido = GetWorld()->SpawnActor<AItemEmRede>(NoChao, Corpo->GetActorLocation() + Corpo->GetActorForwardVector() * 80., FRotator::ZeroRotator);
    if (Caido) { Caido->Encher(Tipo, Saem); } // antes do fim do quadro: já nasce certo nos clientes
    else { Lista.Guardar(Tipo, Saem, Pilha, Casas); } // não coube ali: volta para a bolsa
    Mudou();
}
// fim: bolsa-corpo
