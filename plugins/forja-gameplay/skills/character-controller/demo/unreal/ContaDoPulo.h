// trecho: conta
#pragma once
#include "CoreMinimal.h"

/** Pulo por altura e tempo, com tolerância de borda e memória do botão. Só conta: nada daqui conhece o personagem. */
struct FContaDoPulo
{
    float Altura = 220.f;       // cm
    float AteTopo = 0.36f;      // s
    float Queda = 0.28f;        // s: menor que a subida
    float AlturaMinima = 70.f;  // cm, soltando o botão cedo
    float Borda = 0.10f;        // s em que ainda dá para pular depois de sair do chão
    float Memoria = 0.12f;      // s em que o botão apertado cedo continua valendo
    float QuedaMaxima = 2200.f; // cm/s

    float VelocidadeDoPulo() const { return 2.f * Altura / AteTopo; }
    float GravidadeDe(float VelocidadeZ) const { const float T = VelocidadeZ > 0.f ? AteTopo : Queda; return 2.f * Altura / (T * T); }
    float VelocidadeAoSoltar() const { return FMath::Sqrt(2.f * GravidadeDe(1.f) * AlturaMinima); }

    void Apertar() { TempoBotao = Memoria; }

    /** Uma vez por passo, antes de mover. Devolve true quando é hora de pular. */
    bool Passo(bool bNoChao, float Dt)
    {
        if (bNoChao) { TempoNoAr = 0.f; bPulou = false; } else { TempoNoAr += Dt; }
        const bool bPode = !bPulou && (bNoChao || TempoNoAr <= Borda);
        const bool bPula = TempoBotao > 0.f && bPode;
        TempoBotao = FMath::Max(0.f, TempoBotao - Dt);
        if (bPula) { TempoBotao = 0.f; bPulou = true; } // sem zerar os dois, um aperto vira dois pulos
        return bPula;
    }

private:
    float TempoNoAr = 0.f, TempoBotao = 0.f;
    bool bPulou = false;
};
// fim: conta
