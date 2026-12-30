// trecho: migracao
#pragma once
#include "CoreMinimal.h"
#include "DadosDoSave.h"

/** Leva um save antigo até a versão atual, um degrau por vez. Nunca edite um degrau já publicado: acrescente outro no fim. */
struct FMigracaoDoSave
{
    using FDegrau = void (*)(FDadosDoJogo&);

    static const TArray<FDegrau>& Degraus()
    {
        static const TArray<FDegrau> Lista = {
            // 1 para 2: "Ouro" virou "Moedas".
            [](FDadosDoJogo& D) { D.Moedas = D.Ouro; D.Ouro = 0; },
            // 2 para 3: a única fase marcada virou uma lista.
            [](FDadosDoJogo& D) { if (D.bPassouFase1) { D.Fases.AddUnique(TEXT("1")); } D.bPassouFase1 = false; },
        };
        return Lista;
    }

    /** A versão que este jogo grava. Sai do número de degraus: acrescentar um degrau já sobe a versão, e não dá para esquecer um dos dois. */
    static int32 Versao() { return Degraus().Num() + 1; }

    static void Subir(FDadosDoJogo& Dados, int32 De)
    {
        for (int32 V = FMath::Max(De, 1); V < Versao(); V++) { Degraus()[V - 1](Dados); }
    }
};
// fim: migracao
