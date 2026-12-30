// trecho: cabecalho
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "VersaoDaPartida.h"
#include "BauQueLembra.generated.h"

class UIdDeSave;

UCLASS()
class ABauQueLembra : public AActor
{
    GENERATED_BODY()
public:
    ABauQueLembra();
    virtual void Serialize(FArchive& Ar) override;

    UFUNCTION(BlueprintCallable, Category = "Bau") int32 Abrir();

    /** Leva o que foi lido até o jeito de hoje. Só conta. */
    static int32 MoedasDeHoje(int32 Lidas, int32 Versao) { return Versao < FVersaoDaPartida::MoedasSoltas ? Lidas * 10 : Lidas; }

protected:
    virtual void BeginPlay() override;
    /** Desenhe a tampa no Blueprint filho. Roda ao abrir e ao voltar para a fase. */
    UFUNCTION(BlueprintImplementableEvent, Category = "Bau") void MostrarTampa(bool bAberta);

    UPROPERTY(EditAnywhere, SaveGame, Category = "Bau") int32 Moedas = 30;
    UPROPERTY(SaveGame) bool bAberto = false;

private:
    UPROPERTY(VisibleAnywhere, Category = "Save") TObjectPtr<UIdDeSave> Id;
};
// fim: cabecalho
