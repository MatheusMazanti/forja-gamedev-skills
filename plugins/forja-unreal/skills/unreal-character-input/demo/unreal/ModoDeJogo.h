// trecho: modo
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "ModoDeJogo.generated.h"

UCLASS()
class AModoDeJogo : public AGameModeBase
{
    GENERATED_BODY()
public:
    AModoDeJogo();

protected:
    virtual void BeginPlay() override;

    UPROPERTY(EditDefaultsOnly, Category = "Jogadores") int32 JogadoresNaTela = 1; // 2 divide a tela
};
// fim: modo
