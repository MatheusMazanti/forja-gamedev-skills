// trecho: item-corpo
#include "ItemEmRede.h"
#include "BolsaEmRede.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PlayerState.h"
#include "Net/UnrealNetwork.h"

AItemEmRede::AItemEmRede()
{
    NetDormancy = DORM_DormantAll;
    RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Raiz")); // a malha e a colisão vêm do Blueprint filho
}

void AItemEmRede::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(AItemEmRede, Tipo);
    DOREPLIFETIME(AItemEmRede, Quantos);
}

void AItemEmRede::BeginPlay()
{
    Super::BeginPlay();
    if (HasAuthority()) { Encher(Tipo, ComecaCom); }
}

void AItemEmRede::Encher(FName QualTipo, int32 Quanto)
{
    FlushNetDormancy();
    Tipo = QualTipo; Quantos = Quanto;
}

// Dois jogadores no mesmo quadro: o servidor atende um de cada vez, e o segundo encontra o que sobrou.
void AItemEmRede::Usar(APawn* Quem)
{
    const APlayerState* Jogador = Quem ? Quem->GetPlayerState() : nullptr;
    UBolsaEmRede* Bolsa = Jogador ? Jogador->FindComponentByClass<UBolsaEmRede>() : nullptr;
    if (!Bolsa) { return; }
    const int32 Sobrou = Bolsa->Guardar(Tipo, Quantos);
    if (Sobrou > 0) { Encher(Tipo, Sobrou); } else { Destroy(); }
}
// fim: item-corpo
