// trecho: conta
#pragma once
#include "CoreMinimal.h"

/** Só a conta: nada daqui conhece ator, tela ou som. É por isso que dá para testar sem abrir fase nenhuma. */
struct FContaDaVida
{
    float Maxima = 100.f, Atual = 100.f;

    void Encher(float InMaxima) { Maxima = Atual = InMaxima; }
    bool EstaViva() const { return Atual > 0.f; }

    /** Devolve true só no golpe que matou: dois tiros no mesmo quadro não podem disparar duas mortes. */
    bool Ferir(float Dano)
    {
        if (Dano <= 0.f || !EstaViva()) { return false; }
        Atual = FMath::Max(0.f, Atual - Dano);
        return !EstaViva();
    }

    void Curar(float Quanto) { if (Quanto > 0.f && EstaViva()) { Atual = FMath::Min(Maxima, Atual + Quanto); } }
};
// fim: conta
