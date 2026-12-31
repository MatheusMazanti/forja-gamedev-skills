// trecho: cabecalho
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "GolpeComAviso.h"
#include "ComponenteDeGolpe.generated.h"

class UAnimMontage;

/** O corpo executa o golpe. A árvore só manda começar e pergunta se acabou, e por isso serve para Behavior Tree, State Tree e código. */
UCLASS(ClassGroup = "IA", meta = (BlueprintSpawnableComponent))
class UComponenteDeGolpe : public UActorComponent
{
    GENERATED_BODY()
public:
    UComponenteDeGolpe();
    virtual void TickComponent(float Dt, ELevelTick Tipo, FActorComponentTickFunction* Funcao) override;

    /** Falso se ele já está batendo ou não há alvo. */
    bool Comecar(AActor* InAlvo);
    void Cancelar();
    bool Batendo() const { return Golpe.Fase() != EFaseDoGolpe::Parado; }

    UPROPERTY(EditAnywhere, Category = "Golpe") FGolpeComAviso Golpe;
    UPROPERTY(EditAnywhere, Category = "Golpe") float Dano = 10.f;
    UPROPERTY(EditAnywhere, Category = "Golpe") TObjectPtr<UAnimMontage> Animacao; // o preparo precisa durar o Aviso: é o que o jogador lê

private:
    TWeakObjectPtr<AActor> Alvo;
};
// fim: cabecalho
