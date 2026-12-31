// trecho: passado
#pragma once
#include "CoreMinimal.h"

struct FTiroNoPassado
{
    double Limite = 0.2; // s. Maior, quem tem ping ruim mata gente que já se escondeu

    /** O cliente diz que instante estava vendo. Mentira, futuro e NaN caem dentro do limite. */
    double Instante(double Viu, double Agora) const { return Viu >= Agora - Limite ? FMath::Min(Viu, Agora) : Agora - Limite; }

    /** O tiro passa pela cápsula em pé? Ponto é onde ele entra nela. */
    static bool Toca(const FVector& De, const FVector& Ate, const FVector& Centro, double Raio, double MeiaAltura, FVector& Ponto)
    {
        const FVector Eixo(0., 0., FMath::Max(0., MeiaAltura - Raio)); // sem as duas pontas redondas
        FVector NoTiro = FVector::ZeroVector, NoEixo = FVector::ZeroVector;
        FMath::SegmentDistToSegmentSafe(De, Ate, Centro - Eixo, Centro + Eixo, NoTiro, NoEixo);
        const double Sobra = Raio * Raio - FVector::DistSquared(NoTiro, NoEixo);
        if (Sobra < 0.) { return false; }
        Ponto = NoTiro - (Ate - De).GetSafeNormal() * FMath::Min(FMath::Sqrt(Sobra), FVector::Dist(De, NoTiro));
        return true;
    }
};
// fim: passado
