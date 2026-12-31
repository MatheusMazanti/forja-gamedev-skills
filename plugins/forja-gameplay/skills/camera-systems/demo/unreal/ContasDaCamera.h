// trecho: contas
#pragma once
#include "CoreMinimal.h"

/** Mola com amortecimento crítico: chega rápido, não passa do ponto e dá o mesmo resultado em qualquer taxa de quadros. */
struct FMolaDaCamera
{
    double Passo(double Atual, double Alvo, double Tempo, double Dt)
    {
        const double W = 2. / FMath::Max(1.e-4, Tempo), X = W * Dt, Cai = 1. / (1. + X + 0.48 * X * X + 0.235 * X * X * X);
        const double Falta = Atual - Alvo, Anda = (Velocidade + W * Falta) * Dt;
        Velocidade = (Velocidade - W * Anda) * Cai;
        return Alvo + (Falta + Anda) * Cai;
    }
    void Zerar() { Velocidade = 0.; }

private:
    double Velocidade = 0.;
};

/** Distância da câmera quando uma parede entra no caminho: encurta na hora, volta devagar. */
struct FBracoDaCamera
{
    float TempoDeVolta = 0.4f; // s

    /** Desejada: sem parede. Livre: até onde a esfera andou sem bater. */
    double Passo(double Desejada, double Livre, float Dt)
    {
        const double Falta = FMath::Max(0., Desejada - Livre);
        if (Falta >= Encurtado) { Encurtado = Falta; Mola.Zerar(); } // na hora: um quadro de atraso mostra o lado de dentro da parede
        else { Encurtado = Mola.Passo(Encurtado, Falta, TempoDeVolta, Dt); }
        return Desejada - Encurtado;
    }

private:
    FMolaDaCamera Mola;
    double Encurtado = 0.;
};

/** Altura que a câmera segue: espera o pouso para subir, e acompanha a queda. */
struct FAlturaDePouso
{
    float Subir = 0.4f;   // s da mola, depois de pousar mais alto
    float Descer = 0.1f;  // s da mola na queda: quem cai precisa ver onde vai pousar
    float Folga = 300.f;  // cm acima do último chão sem mexer a câmera: um pouco mais que o pulo

    void Iniciar(double Z) { Valor = Chao = Z; Mola.Zerar(); }

    double Passo(double Z, bool bNoChao, float Dt)
    {
        if (bNoChao || Z < Chao) { Chao = Z; }
        else if (Z > Chao + Folga) { Chao = Z - Folga; } // elevador, trampolim, voo
        return Valor = Mola.Passo(Valor, Chao, Chao < Valor ? Descer : Subir, Dt);
    }

private:
    FMolaDaCamera Mola;
    double Valor = 0., Chao = 0.;
};

/** O ponto que fica no centro da tela: segue o personagem com mola na horizontal e só sobe no pouso. */
struct FCentroDaCamera
{
    float Tempo = 0.15f;   // s: a 600 cm/s, a câmera fica 90 cm para trás
    float Corte = 2000.f;  // cm: acima disto foi teleporte, e a câmera pula em vez de deslizar
    FAlturaDePouso Vertical;

    FVector Passo(const FVector& Alvo, bool bNoChao, float Dt)
    {
        if (!bPronto || FVector::Dist(Alvo, Valor) > Corte) { bPronto = true; Valor = Alvo; Vertical.Iniciar(Alvo.Z); MolaX.Zerar(); MolaY.Zerar(); }
        return Valor = FVector(MolaX.Passo(Valor.X, Alvo.X, Tempo, Dt), MolaY.Passo(Valor.Y, Alvo.Y, Tempo, Dt), Vertical.Passo(Alvo.Z, bNoChao, Dt));
    }

private:
    FMolaDaCamera MolaX, MolaY;
    FVector Valor = FVector::ZeroVector; // sem isto, nasce com lixo de memória
    bool bPronto = false;
};
// fim: contas
