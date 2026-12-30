// trecho: estado
#pragma once
#include "CoreMinimal.h"
#include "Misc/Guid.h"
#include "UObject/SoftObjectPath.h"
#include "EstadoDaPartida.generated.h"

/** O que o save lembra de um ator. */
USTRUCT()
struct FAtorSalvo
{
    GENERATED_BODY()

    UPROPERTY() int32 Versao = 0;       // a FVersaoDaPartida de quando os campos foram gravados
    UPROPERTY() TArray<uint8> Campos;   // os UPROPERTY(SaveGame) do ator
    UPROPERTY() bool bTemLugar = false;
    UPROPERTY() FTransform Lugar;
    UPROPERTY() bool bSumiu = false;    // foi recolhido, quebrado ou morto
    UPROPERTY() FSoftClassPath Classe;  // só de quem nasceu durante o jogo: ao voltar, é preciso criar de novo
};

USTRUCT()
struct FFaseSalva
{
    GENERATED_BODY()

    UPROPERTY() TMap<FGuid, FAtorSalvo> Atores;
};

/** O estado de todas as fases já visitadas. Vai inteiro para o save. */
USTRUCT()
struct FEstadoDaPartida
{
    GENERATED_BODY()

    UPROPERTY() TMap<FName, FFaseSalva> Fases;

    const FAtorSalvo* Achar(FName Fase, const FGuid& Id) const
    {
        const FFaseSalva* F = Fases.Find(Fase);
        return F ? F->Atores.Find(Id) : nullptr;
    }

    void Guardar(FName Fase, const FGuid& Id, const FAtorSalvo& Ator)
    {
        const FAtorSalvo* Antes = Achar(Fase, Id);
        if (Antes && Antes->bSumiu) { return; } // quem foi recolhido não volta porque alguém tirou outra foto
        Fases.FindOrAdd(Fase).Atores.Add(Id, Ator);
    }

    /** O ator saiu do jogo de vez. Quem estava na fase deixa uma marca, porque o arquivo da fase vai trazê-lo de novo. Quem nasceu no jogo é só esquecido. */
    void Sumiu(FName Fase, const FGuid& Id, bool bNasceuNoJogo)
    {
        FFaseSalva& F = Fases.FindOrAdd(Fase);
        F.Atores.Remove(Id);
        if (!bNasceuNoJogo) { FAtorSalvo Marca; Marca.bSumiu = true; F.Atores.Add(Id, Marca); }
    }

    /** Os atores que a fase não traz sozinha. */
    TArray<FGuid> ParaCriar(FName Fase) const
    {
        TArray<FGuid> Ids;
        if (const FFaseSalva* F = Fases.Find(Fase)) { for (const auto& Par : F->Atores) { if (!Par.Value.Classe.IsNull()) { Ids.Add(Par.Key); } } }
        return Ids;
    }
};

/** Uma gravação por vez. A engine não garante a ordem de duas gravações assíncronas: a foto velha poderia chegar por último e ficar. */
struct FFilaDeGravacao
{
    /** Devolve true quando é para gravar já. Se há uma em curso, guarda o pedido. */
    bool Pedir() { if (bEmCurso) { bDeNovo = true; return false; } bEmCurso = true; return true; }
    /** A gravação acabou. Devolve true quando alguém pediu outra no meio. */
    bool Terminar() { bEmCurso = false; const bool bOutra = bDeNovo; bDeNovo = false; return bOutra; }

private:
    bool bEmCurso = false, bDeNovo = false;
};
// fim: estado
