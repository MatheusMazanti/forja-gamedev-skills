// trecho: porta-tempo
#pragma once
#include "CoreMinimal.h"
#include "PortaNoTempo.generated.h"

/** Diz se a porta está aberta e desde quando, no relógio do servidor. Cada máquina calcula o ângulo sozinha, e quem chega depois também. */
USTRUCT()
struct FPortaNoTempo
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, NotReplicated, Category = "Porta") bool bComecaAberta = false; // vem da fase, em cada máquina, e não muda durante o jogo
    UPROPERTY() int32 Viradas = 0;       // só cresce: a quem entra, a engine não manda o campo que voltou ao valor da classe
    UPROPERTY() double MudouEm = -1000.; // s

    bool Aberta() const { return bComecaAberta != (Viradas % 2 != 0); }

    bool Parou(double Agora, double Duracao) const { return Agora - MudouEm >= Duracao; }

    /** 0 é fechada, 1 é aberta. */
    double Abertura(double Agora, double Duracao) const
    {
        const double Passou = Agora - MudouEm;
        const double Fracao = Passou < -1. ? 1. : FMath::Clamp(Passou / Duracao, 0., 1.); // muito no futuro: o relógio do servidor ainda não chegou, então mostre o fim
        return Aberta() ? Fracao : 1. - Fracao;
    }

    /** Só no servidor. No meio do caminho, volta de onde está, sem pulo. */
    void Virar(double Agora, double Duracao)
    {
        const double Onde = Abertura(Agora, Duracao);
        Viradas++;
        MudouEm = Agora - Duracao * (Aberta() ? Onde : 1. - Onde);
    }
};
// fim: porta-tempo
