// trecho: botao
#pragma once
#include "CoreMinimal.h"

/** Lembra de um aperto por um tempo curto e o entrega uma vez. Serve também para a tolerância de borda: marque a cada quadro no chão, com Guardar em 0,10. */
struct FBotaoGuardado
{
    float Guardar = 0.12f; // s

    /** Agora: GetWorld()->GetTimeSeconds(). Para no menu de pausa, e o aperto não envelhece. */
    void Marcar(double Agora) { Quando = Agora; }
    bool Valendo(double Agora) const { return Agora - Quando <= Guardar; }
    void Esquecer() { Quando = -1.e9; }

    /** Pergunte só quando a ação puder acontecer: responder "sim" gasta o aperto, e um toque vale uma ação. */
    bool Consumir(double Agora)
    {
        const bool bSim = Valendo(Agora);
        if (bSim) { Esquecer(); }
        return bSim;
    }

private:
    double Quando = -1.e9;
};
// fim: botao
