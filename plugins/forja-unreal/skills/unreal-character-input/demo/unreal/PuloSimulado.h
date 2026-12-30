// trecho: simulado
#pragma once
#include "CoreMinimal.h"

/** O que o jogador pediu neste passo. São dois bits, que viajam com o movimento. */
struct FPedidoDePulo
{
    static constexpr uint8 BitApertou = 0x10, BitSegurando = 0x20; // FLAG_Custom_0 e FLAG_Custom_1 do FSavedMove_Character

    bool bApertou = false;   // desde o passo anterior: um toque mais curto que o quadro também conta
    bool bSegurando = false;

    uint8 Bits() const { return static_cast<uint8>((bApertou ? BitApertou : 0) | (bSegurando ? BitSegurando : 0)); }
    static FPedidoDePulo De(uint8 Bits) { FPedidoDePulo P; P.bApertou = (Bits & BitApertou) != 0; P.bSegurando = (Bits & BitSegurando) != 0; return P; }
};

/** O que um passo lembra do anterior. Vai inteiro para o movimento guardado. */
struct FEstadoDoPulo
{
    float TempoNoAr = 0.f, TempoBotao = 0.f;
    bool bPulou = false, bSubindo = false;
};

/** A conta de character-controller com os números separados do estado: a mesma função roda no cliente, no servidor e na repetição. */
struct FPuloSimulado
{
    float Altura = 220.f;       // cm
    float AteTopo = 0.36f;      // s
    float Queda = 0.28f;        // s
    float AlturaMinima = 70.f;  // cm, soltando o botão cedo
    float Borda = 0.10f;        // s
    float Memoria = 0.12f;      // s

    float VelocidadeDoPulo() const { return 2.f * Altura / AteTopo; }
    float GravidadeDe(double VelocidadeZ) const { const float T = VelocidadeZ > 0. ? AteTopo : Queda; return 2.f * Altura / (T * T); }
    float VelocidadeAoSoltar() const { return FMath::Sqrt(2.f * GravidadeDe(1.) * AlturaMinima); }

    /** Uma vez por passo, antes de mover. Muda a velocidade vertical e devolve true se pulou agora. */
    bool Passo(FEstadoDoPulo& E, const FPedidoDePulo& Pedido, bool bNoChao, bool bPodePular, float Dt, double& VelocidadeZ) const
    {
        if (bNoChao) { E.TempoNoAr = 0.f; E.bPulou = E.bSubindo = false; } else { E.TempoNoAr += Dt; }
        if (Pedido.bApertou) { E.TempoBotao = Memoria; }
        const bool bPula = bPodePular && !E.bPulou && E.TempoBotao > 0.f && E.TempoNoAr <= Borda;
        E.TempoBotao = bPula ? 0.f : FMath::Max(0.f, E.TempoBotao - Dt);
        if (bPula) { VelocidadeZ = VelocidadeDoPulo(); E.bPulou = E.bSubindo = true; }
        E.bSubindo = E.bSubindo && VelocidadeZ > 0.;
        if (E.bSubindo && !Pedido.bSegurando) { VelocidadeZ = FMath::Min(VelocidadeZ, VelocidadeAoSoltar()); }
        return bPula;
    }
};

/** Depois de uma correção, a engine refaz os passos ainda não confirmados. O primeiro devolve o estado; os outros seguem do que a repetição deu. */
struct FRepeticaoDoPulo
{
    void Comecar() { bPrimeiro = true; }
    void Preparar(FEstadoDoPulo& DoJogo, FEstadoDoPulo& Guardado) { if (bPrimeiro) { DoJogo = Guardado; bPrimeiro = false; } else { Guardado = DoJogo; } }

private:
    bool bPrimeiro = false;
};
// fim: simulado
