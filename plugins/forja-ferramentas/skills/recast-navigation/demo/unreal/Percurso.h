// trecho: percurso
#pragma once
#include "CoreMinimal.h"
#include "Percurso.generated.h"

UENUM(BlueprintType)
enum class ESituacaoDoPercurso : uint8 { SemPedido, Andando, Chegou, SemAcesso, SemCaminho, Travou };

/** O que se lê da engine em um quadro. */
struct FLeituraDoPercurso
{
    FVector Pes = FVector::ZeroVector;  // do agente, no chão
    FVector Alvo = FVector::ZeroVector;
    FVector Fim = FVector::ZeroVector;  // onde acaba o caminho que a engine achou
    bool bParcial = false;       // esse caminho para antes do alvo
    bool bSemCaminho = false;    // a engine não achou caminho nenhum
};

/** Decide quando pedir outro caminho e diz se o agente chegou, travou ou não tem como chegar. */
USTRUCT(BlueprintType)
struct FPercurso
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, Category = "Percurso") float Raio = 50.f;        // cm, o do agente
    UPROPERTY(EditAnywhere, Category = "Percurso") float Chegada = 60.f;     // cm que ainda podem faltar
    UPROPERTY(EditAnywhere, Category = "Percurso") float Folga = 30.f;       // cm a mais para voltar a andar: sem ela, ele treme na borda da chegada
    UPROPERTY(EditAnywhere, Category = "Percurso") float Intervalo = 0.25f;  // s entre dois caminhos
    UPROPERTY(EditAnywhere, Category = "Percurso") float SemSaida = 1.f;     // s entre dois caminhos quando não há como chegar: essa busca percorre o mapa inteiro
    UPROPERTY(EditAnywhere, Category = "Percurso") float AlvoAndou = 50.f;   // cm que o alvo anda até valer um caminho novo
    UPROPERTY(EditAnywhere, Category = "Percurso") float Paciencia = 1.f;    // s sem sair do lugar até contar como travado
    UPROPERTY(EditAnywhere, Category = "Percurso") int32 Grupo = 10;         // quantos vão para o mesmo alvo

    ESituacaoDoPercurso Agora() const { return Situacao; }
    /** Raio do círculo que o grupo parado ocupa em volta do alvo, com 30% de chão vazio: 4,2 m para 50 agentes. */
    float EmVolta() const { return FMath::Max(Chegada, Raio * FMath::Sqrt(Grupo / 0.7f)); }

    /** Espalha os pedidos no tempo: cem agentes criados juntos não calculam no mesmo quadro. */
    void Comecar(int32 Indice)
    {
        Relogio = FMath::Fmod(Indice * 0.618034f, 1.f) * Intervalo;
        Parado = 0.f;
        bPediu = bEsperando = bRetomar = false;
        Situacao = ESituacaoDoPercurso::SemPedido;
    }

    /** Chame uma vez por quadro. Devolve true quando é hora de MoveTo(L.Alvo). */
    bool Passo(const FLeituraDoPercurso& L, float Dt)
    {
        Situacao = Avaliar(L, Dt);
        DesdePedido += Dt;
        Relogio += Dt;
        if (Relogio < Intervalo) { return false; }
        Relogio = FMath::Fmod(Relogio, Intervalo);
        if (!Precisa(L)) { return false; }
        if (!bPediu) { Ancora = L.Pes; }
        if (!bPediu || Mudou(L)) { ParouCom = Chegada; } // alvo em outro lugar: quem estava na fila tenta chegar mais perto
        Pedido = L.Alvo;
        DesdePedido = 0.f;
        bRetomar = false;
        return bPediu = bEsperando = true;
    }

private:
    bool Precisa(const FLeituraDoPercurso& L) const
    {
        if (!bPediu || bRetomar) { return true; }
        if (L.bParcial || L.bSemCaminho || Situacao == ESituacaoDoPercurso::Travou) { return DesdePedido >= SemSaida; }
        return Mudou(L);
    }

    ESituacaoDoPercurso Avaliar(const FLeituraDoPercurso& L, float Dt)
    {
        using E = ESituacaoDoPercurso;
        if (!bPediu) { return E::SemPedido; }
        const bool bResposta = bEsperando, bEstava = Situacao == E::Chegou || Situacao == E::SemAcesso;
        bEsperando = false;
        if (L.bSemCaminho && (bResposta || !bEstava)) { return E::SemCaminho; }
        const float Resta = static_cast<float>(FVector::Dist(L.Pes, L.Fim));
        if (Resta > (bEstava ? ParouCom + Folga : Chegada))
        {
            bRetomar = bRetomar || bEstava; // empurraram quem já tinha parado, e o caminho dele não existe mais
            if (Saiu(L)) { Ancora = L.Pes; Parado = 0.f; return E::Andando; }
            Parado += Dt;
            if (Parado < Paciencia) { return Situacao == E::Travou ? E::Travou : E::Andando; }
            if (Resta > EmVolta()) { return E::Travou; }
            ParouCom = Resta; // parou na fila de quem já chegou: vale como chegada
        }
        if (!bEstava || bResposta) { Ancora = L.Pes; }
        Parado = 0.f;
        return L.bParcial ? E::SemAcesso : E::Chegou;
    }

    bool Mudou(const FLeituraDoPercurso& L) const { return FVector::Dist(L.Alvo, Pedido) > AlvoAndou; }
    bool Saiu(const FLeituraDoPercurso& L) const { return FVector::Dist2D(L.Pes, Ancora) > Raio; }

    ESituacaoDoPercurso Situacao = ESituacaoDoPercurso::SemPedido;
    FVector Pedido = FVector::ZeroVector, Ancora = FVector::ZeroVector; // sem valor, FVector nasce com lixo da memória, e não com zero
    float Relogio = 0.f, DesdePedido = 0.f, Parado = 0.f, ParouCom = 0.f;
    bool bPediu = false, bEsperando = false, bRetomar = false;
};
// fim: percurso
