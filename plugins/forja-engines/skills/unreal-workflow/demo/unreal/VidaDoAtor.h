// trecho: cabecalho
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "ContaDaVida.h"
#include "VidaDoAtor.generated.h" // sempre o último

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FVidaMudou, float, Fracao);
DECLARE_DYNAMIC_MULTICAST_DELEGATE(FVidaAcabou);

UCLASS(ClassGroup = (Jogo), meta = (BlueprintSpawnableComponent))
class UVidaDoAtor : public UActorComponent
{
    GENERATED_BODY()
public:
    /** O designer muda no Blueprint, e nunca em uma instância solta na fase. */
    UPROPERTY(EditDefaultsOnly, Category = "Vida", meta = (ClampMin = "1")) float Maxima = 100.f;

    // O C++ avisa. Quem toca som, treme a tela e some com o corpo é o Blueprint.
    UPROPERTY(BlueprintAssignable, Category = "Vida") FVidaMudou AoMudar;
    UPROPERTY(BlueprintAssignable, Category = "Vida") FVidaAcabou AoMorrer;

    UFUNCTION(BlueprintCallable, Category = "Vida") void Ferir(float Dano);
    UFUNCTION(BlueprintCallable, Category = "Vida") void Curar(float Quanto);

protected:
    virtual void BeginPlay() override;

private:
    FContaDaVida Conta;
};
// fim: cabecalho
