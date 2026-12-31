// trecho: modo
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "ModoDaPartida.generated.h"

/** As regras. Só existe no servidor: em um cliente, GetAuthGameMode devolve nulo. */
UCLASS()
class AModoDaPartida : public AGameModeBase
{
    GENERATED_BODY()
public:
    AModoDaPartida();
    void Morreu(AController* Morto, AController* Quem);

protected:
    virtual void StartPlay() override;
    virtual bool ShouldSpawnAtStartSpot(AController* Player) override { return false; } // sem isto, cada um renasce sempre no ponto em que entrou

    UPROPERTY(EditDefaultsOnly, Category = "Partida") float EsperaParaRenascer = 3.f; // s
    UPROPERTY(EditDefaultsOnly, Category = "Partida") float Duracao = 600.f;          // s
    UPROPERTY(EditDefaultsOnly, Category = "Partida") FString ProximaFase;            // /Game/Fases/Fase02

private:
    void Renascer(TWeakObjectPtr<AController> Quem);
    void Acabou();
};
// fim: modo
