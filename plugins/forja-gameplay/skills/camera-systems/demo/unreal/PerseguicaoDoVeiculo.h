// trecho: perseguicao
#pragma once
#include "CoreMinimal.h"
#include "ContasDaCamera.h"

/** Câmera atrás de um veículo: a mola fica no ângulo e no recuo, e a posição sai deles. Distâncias em cm, ângulos em graus. */
struct FPerseguicaoDoVeiculo
{
    float Tempo = 0.25f;                      // s da mola
    float Recuo = 600.f, Folga = 150.f;       // parado, e quanto a mais na velocidade máxima
    float Altura = 220.f;
    float Olhar = 0.4f;                       // s à frente
    float VelocidadeMaxima = 6400.f;          // cm/s: 230 km/h
    float Pancada = 0.1f;                     // s que a mira leva para aceitar uma velocidade nova
    float Caminho = 0.5f;                     // na derrapagem, de 0 (atrás do bico) a 1 (atrás de onde o veículo vai)
    float FovParado = 60.f, FovNoMaximo = 78.f; // na vertical, como nas outras engines

    FVector Posicao = FVector::ZeroVector, Mira = FVector::ZeroVector; // sem isto, nascem com lixo de memória
    double RecuoAgora = 0., Fov = 60.;

    /** Ao começar e ao teleportar: atrás do veículo, sem deslizar até lá. */
    void Iniciar(double Giro) { Angulo = Giro; RecuoAgora = Recuo; MolaDoAngulo.Zerar(); MolaDoRecuo.Zerar(); MolaX.Zerar(); MolaY.Zerar(); bComecou = false; }

    /** Uma vez por quadro. Giro: o yaw do veículo. Velocidade: nos eixos do mundo, como GetVelocity devolve. */
    void Passo(const FVector& Alvo, double Giro, FVector Velocidade, float Dt)
    {
        Velocidade.Z = 0.; // salto e buraco não balançam a mira
        const double Rapidez = FMath::Min(1., Velocidade.Size() / VelocidadeMaxima);
        const double Desvio = FMath::FindDeltaAngleDegrees(Giro, FMath::RadiansToDegrees(FMath::Atan2(Velocidade.Y, Velocidade.X)));
        if (FMath::Abs(Desvio) < 86.) { Giro += Desvio * Caminho * FMath::Min(1., Velocidade.Size() / 1400.); } // de ré e parado, vale só o bico
        Angulo = MolaDoAngulo.Passo(Angulo, Angulo + FMath::FindDeltaAngleDegrees(Angulo, Giro), Tempo, Dt); // pelo lado curto: sem isto ela dá a volta ao cruzar 180
        RecuoAgora = MolaDoRecuo.Passo(RecuoAgora, Recuo + Folga * Rapidez, Tempo, Dt);
        Posicao = Alvo - FRotator(0., Angulo, 0.).Vector() * RecuoAgora + FVector(0., 0., Altura);
        // Na batida a velocidade muda em um quadro: crua, ela viraria a câmera até 20 graus de uma vez.
        Suave = bComecou ? FVector(MolaX.Passo(Suave.X, Velocidade.X, Pancada, Dt), MolaY.Passo(Suave.Y, Velocidade.Y, Pancada, Dt), 0.) : Velocidade;
        bComecou = true;
        Mira = Alvo + Suave * Olhar;
        Fov = FMath::Lerp(static_cast<double>(FovParado), static_cast<double>(FovNoMaximo), FMath::Pow(FMath::Min(1., Suave.Size() / VelocidadeMaxima), 1.5));
    }

    /** O campo de visão da Unreal é na horizontal: 60 graus na vertical são 91,5 em tela 16:9. */
    static double Horizontal(double Vertical, double Aspecto) { return FMath::RadiansToDegrees(2. * FMath::Atan2(FMath::Tan(FMath::DegreesToRadians(Vertical) * 0.5) * Aspecto, 1.)); }

private:
    FMolaDaCamera MolaDoAngulo, MolaDoRecuo, MolaX, MolaY;
    FVector Suave = FVector::ZeroVector;
    double Angulo = 0.;
    bool bComecou = false;
};
// fim: perseguicao
