// trecho: versao
#pragma once
#include "CoreMinimal.h"
#include "Misc/Guid.h"

/** A versão do que os atores gravam. Só acrescente no fim: o número de cada linha já está no save dos jogadores. */
struct FVersaoDaPartida
{
    enum Tipo : int32
    {
        Primeira = 1,
        MoedasSoltas, // antes, o baú contava em sacos de 10

        // Acrescente a próxima acima desta linha.
        UmaDepoisDaUltima,
        Atual = UmaDepoisDaUltima - 1
    };
    static const FGuid GUID;
};
// fim: versao
