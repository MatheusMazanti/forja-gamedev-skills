// trecho: contas
#pragma once
#include "CoreMinimal.h"

/** Os três níveis: 0 leve, 1 médio, 2 forte. */
struct FNivelDeImpacto
{
    float Trauma, Pausa, Chute; // Pausa em segundos; Chute é o da mola do alvo

    static FNivelDeImpacto De(int32 Nivel)
    {
        static const FNivelDeImpacto Todos[] = {{0.1f, 0.f, -2.f}, {0.3f, 0.06f, -5.f}, {0.7f, 0.12f, -9.f}};
        return Todos[FMath::Clamp(Nivel, 0, 2)];
    }
};

/** Um dono só para a escala do tempo do mundo: pausa do golpe e câmera lenta. */
struct FEscalaDoTempo
{
    float NoGolpe = 0.05f;     // o jogo anda a 5% do tempo: quase para, e ainda se mexe
    float Limite = 0.2f;       // s: nenhuma pausa passa disto
    float CameraLenta = 1.f;

    /** Golpes seguidos usam o maior prazo, e não a soma. Quadro: GFrameCounter. */
    void Golpear(float Segundos, uint64 Quadro) { Resta = FMath::Max(Resta, FMath::Min(Segundos, Limite)); QuadroDoGolpe = Quadro; }

    /** Uma vez por quadro, com o tempo real. */
    float Passo(float DtReal, uint64 Quadro)
    {
        if (Quadro != QuadroDoGolpe) { Resta = FMath::Max(0.f, Resta - DtReal); } // o quadro do golpe já tinha andado antes dele
        return Resta > 0.f ? CameraLenta * NoGolpe : CameraLenta;
    }

private:
    float Resta = 0.f;
    uint64 QuadroDoGolpe = 0;
};

/** Tremor por trauma: cada golpe soma, e o deslocamento usa o quadrado, então batida pequena quase não treme. */
struct FTremorPorTrauma
{
    float Decai = 1.6f;    // trauma por segundo
    float Maximo = 35.f;   // cm, com trauma 1, em jogo visto de lado. Em terceira pessoa, comece com 10
    float Giro = 2.3f;     // graus, com trauma 1
    float Forca = 1.f;     // opção do menu: 0 desliga, 1 é o normal

    void Bater(float Quanto) { Trauma = FMath::Min(1.f, Trauma + Quanto); }

    /** Com o tempo real, e não o da pausa do golpe. X: para o lado, Y: para cima, Z: giro em graus. */
    FVector Passo(float DtReal)
    {
        T += DtReal;
        Trauma = FMath::Max(0.f, Trauma - Decai * DtReal);
        const double S = Trauma * Trauma * Forca;
        return FVector(Maximo * S * Onda(1.), Maximo * S * Onda(1.31), Giro * S * Onda(0.77));
    }

private:
    // Contínuo: FMath::FRand a cada quadro parece defeito, e muda com a taxa de quadros.
    double Onda(double K) const { return (FMath::Sin(T * 37. * K) + FMath::Sin(T * 61. * K + K)) * 0.5; }

    float Trauma = 0.f;
    double T = 0.;
};

/** Esmagar e esticar por mola: responde a golpes seguidos e dá o mesmo resultado a 30 e a 144 quadros por segundo. */
struct FMolaDeImpacto
{
    float Rigidez = 320.f, Amortece = 16.f;

    /** Negativo achata, positivo estica. */
    void Chutar(float Quanto) { V += Quanto; }

    /** Escala: a altura em Z e os lados em X e Y, que conservam o volume. */
    FVector Passo(float Dt)
    {
        const int32 N = FMath::Max(1, FMath::CeilToInt(Dt * 240.f)); // passos curtos: em um quadro longo, a mola explodiria
        const double H = Dt / N;
        for (int32 i = 0; i < N; i++) { V += (-Rigidez * (X - 1.) - Amortece * V) * H; X += V * H; }
        const double Z = FMath::Clamp(X, 0.5, 1.6), Lados = 1. / FMath::Sqrt(Z);
        return FVector(Lados, Lados, Z);
    }
    bool Parada() const { return FMath::Abs(X - 1.) < 0.001 && FMath::Abs(V) < 0.01; }

private:
    double X = 1., V = 0.;
};
// fim: contas
