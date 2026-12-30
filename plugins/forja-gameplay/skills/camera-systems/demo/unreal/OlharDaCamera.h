// trecho: olhar
#pragma once
#include "CoreMinimal.h"

/** O que o mouse ou o analógico pedem, em graus de giro (X) e de inclinação (Y). */
struct FOlharDaCamera
{
    float GrausPorUnidade = 1.4f;    // mouse: calibre uma vez; dá 0,1 grau por pixel se o valor já chega multiplicado por 0,07
    float GrausPorSegundo = 180.f;   // analógico no fim do curso
    float Sensibilidade = 1.f;       // opção do menu
    bool bInverterX = false, bInverterY = false; // opções do menu
    float Minimo = -70.f, Maximo = 30.f;         // graus: negativo olha para baixo

    /** O mouse já entrega o quanto andou no quadro. O analógico entrega velocidade, e só ele usa o tempo. */
    FVector2D DoMouse(const FVector2D& Valor) const { return Opcoes(Valor * GrausPorUnidade); }
    FVector2D DoAnalogico(const FVector2D& Valor, float Dt) const { return Opcoes(Valor * (GrausPorSegundo * Dt)); }

    FRotator Girar(const FRotator& Atual, const FVector2D& Graus) const
    {
        return FRotator(FMath::Clamp(FRotator::NormalizeAxis(Atual.Pitch) + Graus.Y, static_cast<double>(Minimo), static_cast<double>(Maximo)), Atual.Yaw + Graus.X, 0.);
    }

private:
    FVector2D Opcoes(const FVector2D& G) const { return FVector2D(bInverterX ? -G.X : G.X, bInverterY ? -G.Y : G.Y) * Sensibilidade; }
};
// fim: olhar
