// trecho: linha
#pragma once
#include "CoreMinimal.h"

struct FInstante
{
    double Quando = 0.; // s, no relógio do servidor
    FVector Onde = FVector::ZeroVector;
    double Giro = 0.;   // graus
};

/** Onde um corpo esteve. Serve dos dois lados: o cliente mostra os outros um pouco no passado, e o servidor volta o alvo para conferir um tiro. */
struct FLinhaDoTempo
{
    double Guarda = 0.5;      // s de passado
    double Parado = 0.25;     // s sem notícia: ele estava quieto, e não deslizando devagar
    double Passo = 1. / 30.;  // s entre duas notícias

    void Anotar(const FInstante& Novo)
    {
        if (!Pontos.IsEmpty())
        {
            FInstante Antes = Pontos.Last();
            if (!(Novo.Quando > Antes.Quando)) { return; } // repetido, ou fora de ordem
            if (Novo.Quando - Antes.Quando > Parado) { Antes.Quando = Novo.Quando - Passo; Pontos.Add(Antes); }
        }
        Pontos.Add(Novo);
        while (Pontos.Num() > 2 && Pontos[1].Quando < Novo.Quando - Guarda) { Pontos.RemoveAt(0); }
    }

    bool Vazia() const { return Pontos.IsEmpty(); }

    /** Fora do que foi guardado, devolve a ponta mais próxima: parar no lugar errado incomoda menos do que inventar movimento. */
    FInstante Em(double Quando) const
    {
        check(!Vazia());
        int32 i = Pontos.Num() - 1;
        while (i > 0 && Pontos[i - 1].Quando > Quando) { i--; }
        const FInstante& B = Pontos[i];
        if (i == 0 || Quando >= B.Quando) { return B; }
        const FInstante& A = Pontos[i - 1];
        const double T = (Quando - A.Quando) / (B.Quando - A.Quando);
        return {Quando, FMath::Lerp(A.Onde, B.Onde, T), A.Giro + FMath::FindDeltaAngleDegrees(A.Giro, B.Giro) * T}; // de 359 para 1 grau anda 2, e não 358
    }

private:
    TArray<FInstante> Pontos; // em ordem de tempo
};
// fim: linha
