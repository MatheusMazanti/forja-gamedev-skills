// trecho: troca
#pragma once
#include "CoreMinimal.h"

/** Uma tecla da tela de controles. Vaga: o Slot da engine; cada linha tem uma para o teclado e uma para o controle. */
struct FTeclaUsada
{
    FName Linha, Tecla;
    bool bControle = false;
    int32 Vaga = 0;
};

struct FTrocaDeTecla
{
    FName Conflito;  // vazio: pode trocar. Senão, a linha que já usa a tecla
    int32 Vaga = 0;  // onde gravar

    /** A tecla nova entra no lugar da antiga do mesmo aparelho. A do outro aparelho não é tocada. */
    static FTrocaDeTecla Decidir(FName Linha, FName Nova, bool bControle, const TArray<FTeclaUsada>& Mapa)
    {
        FTrocaDeTecla R;
        bool bAchou = false;
        TArray<int32> Ocupadas;
        for (const FTeclaUsada& T : Mapa)
        {
            if (T.Linha == Linha)
            {
                Ocupadas.Add(T.Vaga);
                if (T.bControle == bControle && !bAchou) { R.Vaga = T.Vaga; bAchou = true; }
            }
            else if (T.Tecla == Nova) { R.Conflito = T.Linha; }
        }
        while (!bAchou && Ocupadas.Contains(R.Vaga)) { R.Vaga++; } // linha que ainda não tinha tecla neste aparelho
        return R;
    }
};
// fim: troca
