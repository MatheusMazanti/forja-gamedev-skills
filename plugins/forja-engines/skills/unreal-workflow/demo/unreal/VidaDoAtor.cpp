// trecho: corpo
#include "VidaDoAtor.h"

void UVidaDoAtor::BeginPlay()
{
    Super::BeginPlay();
    Conta.Encher(Maxima); // aqui, e não no construtor: lá o valor do Blueprint ainda não chegou
}

void UVidaDoAtor::Ferir(float Dano)
{
    const bool bMorreu = Conta.Ferir(Dano);
    AoMudar.Broadcast(Conta.Atual / Conta.Maxima);
    if (bMorreu) { AoMorrer.Broadcast(); }
}

void UVidaDoAtor::Curar(float Quanto)
{
    Conta.Curar(Quanto);
    AoMudar.Broadcast(Conta.Atual / Conta.Maxima);
}
// fim: corpo
