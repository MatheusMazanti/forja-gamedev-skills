// trecho: memoria
#pragma once
#include "CoreMinimal.h"
#include "MemoriaDoAlvo.generated.h"

UENUM(BlueprintType)
enum class EConhecimentoDoAlvo : uint8 { Nada, Suspeita, Certeza };

/** O AI Perception diz "vi" ou "não vi" na hora. Isto põe tempo no meio: notar demora, e esquecer também. */
USTRUCT(BlueprintType)
struct FMemoriaDoAlvo
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, Category = "Memoria") float TempoNotar = 0.6f; // s vendo, até ter certeza; na metade disso, desconfia
    UPROPERTY(EditAnywhere, Category = "Memoria") float Perto = 600.f;     // cm: daqui para dentro ele nota em 0,38 s
    UPROPERTY(EditAnywhere, Category = "Memoria") float Certeza = 3.f;     // s sem ver até a certeza virar suspeita
    UPROPERTY(EditAnywhere, Category = "Memoria") float Suspeita = 10.f;   // s sem estímulo nenhum até esquecer

    /** Uma vez por quadro. Onde e Distancia só contam quando bVe. */
    void Passo(bool bVe, const FVector& Onde, double Distancia, float Dt)
    {
        Medidor = FMath::Clamp(Medidor + (bVe ? Dt / TempoNotar * (Distancia < Perto ? 1.6f : 1.f) : -Dt / 2.f), 0.f, 1.f);
        SemEstimulo += Dt;
        SemCerteza += Dt;
        if (bVe && (bSuspeita || Medidor >= 0.5f)) { bSuspeita = true; UltimoLugar = Onde; SemEstimulo = 0.f; }
        if (bVe && (bCerteza || Medidor >= 1.f)) { bCerteza = true; SemCerteza = 0.f; }
        if (SemCerteza > Certeza) { bCerteza = false; }
        if (SemEstimulo > Suspeita) { bSuspeita = false; }
    }

    /** Barulho: vai conferir, sem saber quem foi. */
    void Ouviu(const FVector& Onde)
    {
        if (bCerteza) { return; } // quem sabe onde o alvo está não troca por um barulho
        bSuspeita = true; UltimoLugar = Onde; SemEstimulo = 0.f;
        Medidor = FMath::Max(Medidor, 0.5f); // já desconfiado, ele nota na metade do tempo
    }

    /** Dano: conta como ver quem bateu, a qualquer distância. */
    void Feriu(const FVector& DeOnde) { bSuspeita = bCerteza = true; UltimoLugar = DeOnde; SemEstimulo = SemCerteza = 0.f; Medidor = 1.f; }

    EConhecimentoDoAlvo Conhecimento() const { return bCerteza ? EConhecimentoDoAlvo::Certeza : bSuspeita ? EConhecimentoDoAlvo::Suspeita : EConhecimentoDoAlvo::Nada; }
    float Alerta() const { return Medidor; } // 0 a 1: mostre com som ou ícone
    FVector Lugar() const { return UltimoLugar; }

private:
    FVector UltimoLugar = FVector::ZeroVector;
    float Medidor = 0.f, SemEstimulo = 0.f, SemCerteza = 0.f;
    bool bCerteza = false, bSuspeita = false;
};
// fim: memoria
