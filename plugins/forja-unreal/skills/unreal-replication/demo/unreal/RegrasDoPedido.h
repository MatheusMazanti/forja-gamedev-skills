// trecho: regras
#pragma once
#include "CoreMinimal.h"

/** Um pedido a cada Intervalo. A Folga perdoa o que a rede segurou e entregou junto. É também o que alguém consegue guardar parado: Folga / Intervalo tiros, e nunca mais. */
struct FCadencia
{
    double Intervalo; // s
    double Folga;     // s: um quadro a 30 por segundo na máquina de quem joga; no servidor, o tempo de reenviar o que se perdeu

    explicit FCadencia(double InIntervalo = 0.1, double InFolga = 0.034) : Intervalo(InIntervalo), Folga(InFolga) {}

    bool Passa(double Agora)
    {
        if (!(Agora >= Proximo - Folga)) { return false; }
        Proximo = FMath::Max(Proximo, Agora) + Intervalo;
        return true;
    }

private:
    double Proximo = 0.;
};

/** Até onde o servidor aceita que as coisas não batam. O corpo que ele vê está atrasado, e mais ainda quando corre. Escrito para NaN não passar. */
struct FDistanciaPermitida
{
    double Fixa = 60.;   // cm: câmera, agachar, arredondamento
    double Atraso = 0.2; // s de movimento que o servidor ainda pode não ter recebido

    bool Vale(double Distancia, double Limite, double Velocidade) const { return Distancia <= Limite + Fixa + Velocidade * Atraso; }
};

struct FPedidoDeTiro { FVector Origem = FVector::ZeroVector, Direcao = FVector::ZeroVector; };          // o que o cliente diz
struct FCorpoNoServidor { FVector Olhos = FVector::ZeroVector, Mira = FVector::ZeroVector, Velocidade = FVector::ZeroVector; }; // o que o servidor sabe

enum class ERecusaDeTiro : uint8 { Nenhuma, Direcao, Origem, Angulo, Cadencia };

struct FRegrasDoTiro
{
    FCadencia Cadencia{0.1, 0.6};
    FDistanciaPermitida Distancia;
    double Desvio = 60.;    // graus entre o tiro e a mira que o servidor conhece
    double Alcance = 10000.; // cm

    ERecusaDeTiro Julgar(const FPedidoDeTiro& Pedido, const FCorpoNoServidor& Corpo, double Agora)
    {
        const FVector Direcao = Pedido.Direcao.GetSafeNormal();
        if (!(Direcao.SizeSquared() > 0.5)) { return ERecusaDeTiro::Direcao; }
        if (!Distancia.Vale(FVector::Dist(Pedido.Origem, Corpo.Olhos), 0., Corpo.Velocidade.Size())) { return ERecusaDeTiro::Origem; }
        if (!((Direcao | Corpo.Mira.GetSafeNormal()) >= FMath::Cos(FMath::DegreesToRadians(Desvio)))) { return ERecusaDeTiro::Angulo; }
        return Cadencia.Passa(Agora) ? ERecusaDeTiro::Nenhuma : ERecusaDeTiro::Cadencia; // por último: pedido recusado não gasta a vez do próximo
    }
};
// fim: regras
