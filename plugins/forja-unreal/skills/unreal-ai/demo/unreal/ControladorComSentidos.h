// trecho: cabecalho
#pragma once
#include "CoreMinimal.h"
#include "AIController.h"
#include "MemoriaDoAlvo.h"
#include "Perception/AIPerceptionTypes.h"
#include "ControladorComSentidos.generated.h"

class UAIPerceptionComponent;
class UAISenseConfig_Damage;
class UAISenseConfig_Hearing;
class UAISenseConfig_Sight;
class UBehaviorTree;

/** Junta visão, audição e dano no que a árvore precisa saber. Não decide nada. */
UCLASS()
class AControladorComSentidos : public AAIController
{
    GENERATED_BODY()
public:
    AControladorComSentidos();
    virtual void Tick(float Dt) override;

    /** Vazio se você usa State Tree. */
    UPROPERTY(EditDefaultsOnly, Category = "IA") TObjectPtr<UBehaviorTree> Arvore;
    UPROPERTY(EditDefaultsOnly, Category = "IA") FMemoriaDoAlvo Memoria;
    UPROPERTY(EditDefaultsOnly, Category = "IA") float Andar = 150.f;  // cm/s
    UPROPERTY(EditDefaultsOnly, Category = "IA") float Correr = 400.f; // cm/s, quando tem certeza

    // O que a árvore lê.
    UPROPERTY(BlueprintReadOnly, Category = "IA") EConhecimentoDoAlvo Conhecimento = EConhecimentoDoAlvo::Nada;
    UPROPERTY(BlueprintReadOnly, Category = "IA") TObjectPtr<AActor> Alvo;  // só enquanto ele está à vista: sem isto, a árvore perseguiria através da parede
    UPROPERTY(BlueprintReadOnly, Category = "IA") FVector Lugar = FVector::ZeroVector; // onde viu, ouviu ou apanhou por último
    UPROPERTY(BlueprintReadOnly, Category = "IA") float Alerta = 0.f;       // 0 a 1, para o ícone em cima da cabeça
    UPROPERTY(BlueprintReadOnly, Category = "IA") bool bNoAlcance = false;  // dá para bater agora

protected:
    virtual void BeginPlay() override;
    virtual void OnPossess(APawn* Corpo) override;

    UPROPERTY(VisibleAnywhere, Category = "IA") TObjectPtr<UAIPerceptionComponent> Sentidos;
    UPROPERTY(VisibleAnywhere, Category = "IA") TObjectPtr<UAISenseConfig_Sight> Visao;
    UPROPERTY(VisibleAnywhere, Category = "IA") TObjectPtr<UAISenseConfig_Hearing> Audicao;
    UPROPERTY(VisibleAnywhere, Category = "IA") TObjectPtr<UAISenseConfig_Damage> Dor;

private:
    UFUNCTION() void AoPerceber(AActor* Quem, FAIStimulus Estimulo);
    AActor* MaisPertoNaVista() const;

    TWeakObjectPtr<AActor> Visto;
    float ProximaVista = 0.f;
};
// fim: cabecalho
