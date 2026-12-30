// trecho: jogador-corpo
#include "JogadorDaPartida.h"
#include "BolsaEmRede.h"
#include "Net/UnrealNetwork.h"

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
}
// fim: jogador-corpo
