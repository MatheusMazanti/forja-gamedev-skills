// trecho: jogador-corpo
#include "JogadorDaPartida.h"
#include "BolsaEmRede.h"
#include "Net/UnrealNetwork.h"

DEFINE_LOG_CATEGORY_STATIC(LogJogadorDaPartida, Log, All);

AJogadorDaPartida::AJogadorDaPartida() { Bolsa = CreateDefaultSubobject<UBolsaEmRede>(TEXT("Bolsa")); }

void AJogadorDaPartida::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps); // sem esta linha, somem o nome e o ping
    DOREPLIFETIME(AJogadorDaPartida, Abates);
    DOREPLIFETIME(AJogadorDaPartida, Mortes);
}

void AJogadorDaPartida::ContarAbate() { Abates++; ForceNetUpdate(); }
void AJogadorDaPartida::ContarMorte() { Mortes++; ForceNetUpdate(); }

// Na troca de fase, a engine cria um Player State novo e chama esta função no velho. O que não for copiado aqui se perde.
void AJogadorDaPartida::CopyProperties(APlayerState* Novo)
{
    Super::CopyProperties(Novo);
    if (AJogadorDaPartida* Depois = Cast<AJogadorDaPartida>(Novo))
    {
        Depois->Abates = Abates;
        Depois->Mortes = Mortes;
        Depois->Bolsa->CopiarDe(*Bolsa);
    }
    else { UE_LOG(LogJogadorDaPartida, Warning, TEXT("a fase nova usa outro Player State: placar e bolsa de %s se perderam"), *GetPlayerName()); }
}
// fim: jogador-corpo
