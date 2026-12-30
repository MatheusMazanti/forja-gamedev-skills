// trecho: de-lado
#pragma once
#include "CoreMinimal.h"
#include "ContasDaCamera.h"

/** Fase vista de lado: zona morta, antecipação na direção do movimento, mola, e corte quando o alvo teleporta. X é o eixo da fase, Y é a altura. */
struct FSeguirDeLado
{
    float ZonaMorta = 80.f;                      // cm para cada lado, sem mexer a tela
    float Antecipar = 0.4f, MaisAFrente = 300.f; // s à frente, e o limite em cm
    float Tempo = 0.2f;                          // s da mola na horizontal
    float Corte = 3600.f;                        // cm: 2 telas de 18 m
    FAlturaDePouso Vertical;

    void Iniciar(const FVector2D& Alvo) { Posicao = Alvo; Mola.Zerar(); Vertical.Iniciar(Alvo.Y); bPronto = true; }

    FVector2D Passo(const FVector2D& Alvo, double Velocidade, bool bNoChao, float Dt)
    {
        if (!bPronto || (Alvo - Posicao).Size() > Corte) { Iniciar(Alvo); return Posicao; }
        double Meta = Alvo.X + FMath::Clamp(Velocidade * Antecipar, -static_cast<double>(MaisAFrente), static_cast<double>(MaisAFrente));
        Meta = FMath::Abs(Meta - Posicao.X) <= ZonaMorta ? Posicao.X : Meta - FMath::Sign(Meta - Posicao.X) * ZonaMorta; // só o que passou da zona
        return Posicao = FVector2D(Mola.Passo(Posicao.X, Meta, Tempo, Dt), Vertical.Passo(Alvo.Y, bNoChao, Dt));
    }

private:
    FMolaDaCamera Mola;
    FVector2D Posicao = FVector2D::ZeroVector;
    bool bPronto = false;
};
// fim: de-lado
