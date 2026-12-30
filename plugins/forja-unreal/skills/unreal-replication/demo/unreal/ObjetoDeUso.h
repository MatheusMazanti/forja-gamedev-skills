// trecho: objeto
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "ObjetoDeUso.generated.h"

/** Porta, alavanca, item no chão. Ele não tem dono, então nenhum cliente consegue mandar RPC por ele: o pedido sai de UMaosEmRede, no corpo do jogador. */
UCLASS(Abstract)
class AObjetoDeUso : public AActor
{
    GENERATED_BODY()
public:
    AObjetoDeUso() { bReplicates = true; }

    /** Só roda no servidor, com a distância já conferida. */
    virtual void Usar(APawn* Quem) {}

    UPROPERTY(EditDefaultsOnly, Category = "Uso") float Alcance = 250.f; // cm
};
// fim: objeto
