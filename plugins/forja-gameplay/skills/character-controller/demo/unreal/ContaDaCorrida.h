// trecho: corrida
#pragma once
#include "CoreMinimal.h"

/** Velocidade no chão: arrancar, parar e virar, cada um no seu tempo. */
struct FContaDaCorrida
{
    float AteMaxima = 0.10f, AteParar = 0.08f, ParaVirar = 0.08f; // s

    FVector Passo(const FVector& Atual, const FVector& Alvo, double Maxima, float Dt)
    {
        const bool bParar = Alvo.IsNearlyZero();
        if (!bParar && Atual.SizeSquared() > 100. && (Atual.GetSafeNormal() | Alvo.GetSafeNormal()) < 0.7) { bVirando = true; } // e continua até o alvo: a segunda metade também é virada
        else if (bParar || Atual.Equals(Alvo)) { bVirando = false; }
        const float Tempo = bParar ? AteParar : bVirando ? ParaVirar * 0.5f : AteMaxima; // virar muda o dobro da velocidade
        const FVector Falta = Alvo - Atual;
        const double Cabe = Maxima / Tempo * Dt;
        return Falta.Size() <= Cabe ? Alvo : Atual + Falta.GetSafeNormal() * Cabe;
    }

private:
    bool bVirando = false;
};
// fim: corrida
