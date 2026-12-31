// trecho: regra-vida
#pragma once
#include "CoreMinimal.h"

/** Quanto sobra depois de um golpe. Só o servidor chama. Morto não apanha nem se cura: quem devolve a vida é o corpo novo. */
struct FRegraDeVida
{
    float Maxima = 100.f;
    double Protecao = 2.; // s sem levar dano depois de nascer

    float Ferir(float Vida, float Dano, double SegundosDeVida) const
    {
        const bool bVale = Dano > 0.f && Vida > 0.f && SegundosDeVida >= Protecao; // NaN não passa
        return bVale ? FMath::Max(0.f, Vida - Dano) : Vida;
    }
    float Curar(float Vida, float Quanto) const { return Quanto > 0.f && Vida > 0.f ? FMath::Min(Maxima, Vida + Quanto) : Vida; }

    /** A mudança que cruza o zero acontece uma vez, mesmo com dois golpes no mesmo quadro. */
    static bool MorreuAgora(float Antes, float Agora) { return Antes > 0.f && Agora <= 0.f; }
};
// fim: regra-vida
