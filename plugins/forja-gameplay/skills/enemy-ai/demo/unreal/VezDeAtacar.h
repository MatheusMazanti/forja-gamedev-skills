// trecho: vez
#pragma once
#include "CoreMinimal.h"

/** Limita quantos do grupo atacam juntos. Uma só para o grupo inteiro. */
class FVezDeAtacar
{
public:
    explicit FVezDeAtacar(int32 InMaximo = 2, float InValidade = 0.5f) : Maximo(InMaximo), Validade(InValidade) {}

    int32 Ocupadas() const { return Donos.Num(); }

    /** Chame em todo passo em que o inimigo quer atacar. Devolve true quando a vez é dele. */
    bool Pedir(const void* Quem, float Dt)
    {
        if (Achar(Quem) != INDEX_NONE) { return true; }
        for (int32 i = Donos.Num() - 1; i >= 0; i--)
        {
            // Um dono destruído não avisa ninguém. Se ele parou de agir enquanto outro espera, a vez volta para a fila.
            const float Parado = Donos[i].Espera.FindRef(Quem) + Dt;
            Donos[i].Espera.Add(Quem, Parado);
            if (Parado > Validade) { Donos.RemoveAt(i); }
        }
        if (Donos.Num() >= Maximo) { return false; }
        FDono Novo;
        Novo.Quem = Quem;
        Donos.Add(Novo);
        return true;
    }

    /** O dono avisa que segue agindo. Devolve false se a vez já não é dele. */
    bool Renovar(const void* Quem)
    {
        const int32 i = Achar(Quem);
        if (i != INDEX_NONE) { Donos[i].Espera.Empty(); }
        return i != INDEX_NONE;
    }

    void Soltar(const void* Quem) { Donos.RemoveAll([Quem](const FDono& D) { return D.Quem == Quem; }); }

private:
    struct FDono
    {
        const void* Quem = nullptr;
        TMap<const void*, float> Espera; // quem está na fila e há quantos segundos não vê este dono agir
    };
    int32 Achar(const void* Quem) const { return Donos.IndexOfByPredicate([Quem](const FDono& D) { return D.Quem == Quem; }); }

    int32 Maximo;
    float Validade; // s sem agir até a vez passar adiante, quando há alguém esperando
    TArray<FDono> Donos;
};
// fim: vez
