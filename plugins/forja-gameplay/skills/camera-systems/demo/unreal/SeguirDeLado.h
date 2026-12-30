// trecho: de-lado
#pragma once
#include "CoreMinimal.h"
#include "ContasDaCamera.h"

/** Fase vista de lado: zona morta, antecipação na direção do movimento, mola, e corte quando o alvo teleporta. Tudo em fração da tela. X é o eixo da fase, Y é a altura. */
struct FSeguirDeLado
{
    float Tela = 1800.f;                 // cm de largura que a câmera mostra
    float Corte = 3600.f;                // cm: acima de 2 telas, foi teleporte
    float VelocidadeMaxima = 600.f;      // a do personagem, em cm/s
    float Frente = 0.15f, Morta = 0.02f; // frações da tela: quanto ela olha à frente, e quanto ele anda sem mexê-la
    float Tempo = 0.3f;                  // s da mola na horizontal
    FAlturaDePouso Vertical;

    void Iniciar(const FVector2D& Alvo) { Posicao = Alvo; Mola.Zerar(); Vertical.Iniciar(Alvo.Y); bPronto = true; }

    FVector2D Passo(const FVector2D& Alvo, double Velocidade, bool bNoChao, float Dt)
    {
        const float ZonaMorta = Morta * Tela, MaisAFrente = Frente * Tela, Antecipar = MaisAFrente / VelocidadeMaxima;
        if (!bPronto || (Alvo - Posicao).Size() > Corte) { Iniciar(Alvo); return Posicao; }
        double Meta = Alvo.X + FMath::Clamp(Velocidade * Antecipar, -static_cast<double>(MaisAFrente), static_cast<double>(MaisAFrente));
        Meta = FMath::Abs(Meta - Posicao.X) <= ZonaMorta ? Posicao.X : Meta - FMath::Sign(Meta - Posicao.X) * ZonaMorta; // só o que passou da zona
        Meta += Velocidade * Tempo; // a mola fica velocidade × tempo para trás: isto devolve
        return Posicao = FVector2D(Mola.Passo(Posicao.X, Meta, Tempo, Dt), Vertical.Passo(Alvo.Y, bNoChao, Dt));
    }

private:
    FMolaDaCamera Mola;
    FVector2D Posicao = FVector2D::ZeroVector;
    bool bPronto = false;
};
// fim: de-lado
