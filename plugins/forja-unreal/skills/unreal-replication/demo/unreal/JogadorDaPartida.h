// trecho: jogador
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/PlayerState.h"
#include "JogadorDaPartida.generated.h"

class UBolsaEmRede;

/** Um por pessoa, em todas as máquinas. Sobrevive à morte do corpo: placar e bolsa moram aqui. */
UCLASS()
class AJogadorDaPartida : public APlayerState
{
    GENERATED_BODY()
public:
    AJogadorDaPartida();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
    void ContarAbate();
    void ContarMorte();

    UPROPERTY(Replicated, BlueprintReadOnly, Category = "Placar") int32 Abates = 0;
    UPROPERTY(Replicated, BlueprintReadOnly, Category = "Placar") int32 Mortes = 0;
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Bolsa") TObjectPtr<UBolsaEmRede> Bolsa;

protected:
    virtual void CopyProperties(APlayerState* Novo) override;
};
// fim: jogador
