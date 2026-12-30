// trecho: cabecalho
#pragma once
#include "CoreMinimal.h"
#include "VezDeAtacar.h"
#include "CerebroDoInimigo.generated.h"

UENUM(BlueprintType)
enum class EEstadoDoInimigo : uint8 { Patrulha, Perseguir, Procurar, Aviso, Golpe, Descanso, Atordoado, Morto };

USTRUCT(BlueprintType)
struct FAjusteDoInimigo
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Visao = 1200.f;      // cm
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Cone = 110.f;        // graus, de ponta a ponta
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Perto = 250.f;       // cm: daqui para dentro ele percebe de qualquer lado
    UPROPERTY(EditAnywhere, Category = "Inimigo") float TempoNotar = 0.6f;   // s, e menos quando o jogador está na metade mais próxima
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Memoria = 3.f;       // s sem ver até parar de perseguir
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Procura = 4.f;       // s
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Alcance = 180.f;     // cm, entre os centros das cápsulas
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Arco = 120.f;        // graus, de ponta a ponta, em que o golpe acerta
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Aviso = 0.45f;       // s
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Golpe = 0.15f;       // s
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Descanso = 0.9f;     // s
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Andar = 150.f;       // cm/s
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Correr = 400.f;      // cm/s
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Pausa = 2.f;         // s parado em cada ponto da patrulha
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Paciencia = 30.f;    // s tentando chegar a um ponto antes de desistir dele
};

/** O que a cena conta ao cérebro em cada passo. */
struct FSentidosDoInimigo
{
    FVector Posicao = FVector::ZeroVector, Frente = FVector::ForwardVector; // do inimigo
    FVector Jogador = FVector::ZeroVector;
    bool bParede = true;     // há parede entre os olhos e o jogador
    bool bChegou = false;    // o caminho até Destino() acabou
};

/** Decide o que o inimigo faz. Não move nada: diz para onde ir, a que velocidade e para onde olhar. */
class FCerebroDoInimigo
{
public:
    /** Recomeça do zero. InRota são os pontos da patrulha, com pelo menos um, que é o posto para onde ele volta. */
    void Comecar(const FAjusteDoInimigo& InAjuste, FVezDeAtacar& InVez, const TArray<FVector>& InRota);
    void Passo(const FSentidosDoInimigo& S, float Dt);

    void Morrer() { if (E != EEstadoDoInimigo::Morto) { Mudar(EEstadoDoInimigo::Morto); } }
    /** Levou dano: conta como ver quem bateu, a qualquer distância. Não interrompe o golpe dele. */
    void Ferir(const FVector& DeOnde);
    /** Interrompe o golpe. */
    void Atordoar(float Segundos);
    /** Saiu da cena: a vez volta na hora. */
    void Sair() { if (Vez) { Vez->Soltar(this); } }

    EEstadoDoInimigo Estado() const { return E; }
    int32 Trocas() const { return NumTrocas; }      // mudou desde a última vez que você olhou? troque a animação
    bool Acertou() const { return bAcertou; }       // vale só no passo em que o golpe pega: tire a vida do jogador
    float Alerta() const { return Medidor; }        // 0 a 1: mostre com som ou ícone
    FVector Frente() const { return Olhar; }
    FVector Destino() const { return Alvo; }
    bool Atacando() const { return E == EEstadoDoInimigo::Aviso || E == EEstadoDoInimigo::Golpe || E == EEstadoDoInimigo::Descanso; }
    /** true: o corpo fica parado e vira para Frente(). false: ele olha para onde anda. */
    bool Encara() const { return bEncarando || Atacando(); }
    float Velocidade() const;

private:
    void Mudar(EEstadoDoInimigo Novo);
    void Patrulhar(bool bChegou, float Dt);
    bool Ve(const FSentidosDoInimigo& S) const;
    bool NaFrente(const FSentidosDoInimigo& S, float Graus) const;

    FAjusteDoInimigo A;
    FVezDeAtacar* Vez = nullptr;
    TArray<FVector> Rota;
    EEstadoDoInimigo E = EEstadoDoInimigo::Patrulha;
    int32 Ponto = 0, NumTrocas = 0;
    float T = 0.f, SemVer = 0.f, Tonto = 0.f, Parado = 0.f, Viagem = 0.f, Medidor = 0.f;
    bool bViuAlguem = false, bEncarando = false, bAcertou = false;
    FVector Olhar = FVector::ForwardVector, Alvo = FVector::ZeroVector; // sem valor, FVector nasce com lixo da memória, e não com zero
    FVector Ultimo = FVector::ZeroVector; // onde viu o jogador pela última vez
    FVector Posto = FVector::ZeroVector;  // para onde olhava quando nasceu
};
// fim: cabecalho
