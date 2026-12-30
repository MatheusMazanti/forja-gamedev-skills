// trecho: cabecalho
#pragma once
#include "CoreMinimal.h"
#include "DetourCrowdAIController.h"
#include "Percurso.h"
#include "ControladorPerseguidor.generated.h"

/** Leva o corpo até o alvo, desviando dos outros. Leia Situacao() para escolher o que o inimigo faz. */
UCLASS()
class AControladorPerseguidor : public ADetourCrowdAIController
{
    GENERATED_BODY()
public:
    AControladorPerseguidor(const FObjectInitializer& Inicializador);
    virtual void Tick(float Dt) override;

    UFUNCTION(BlueprintCallable, Category = "Percurso") void Seguir(AActor* Novo) { Alvo = Novo; }
    UFUNCTION(BlueprintPure, Category = "Percurso") ESituacaoDoPercurso Situacao() const { return Percurso.Agora(); }
    /** Falso assim que se sabe que o caminho para antes do alvo, muito antes de o corpo chegar lá. */
    UFUNCTION(BlueprintPure, Category = "Percurso") bool Alcanca() const { return !bParcial && !bSemCaminho; }

    UPROPERTY(EditAnywhere, Category = "Percurso") FPercurso Percurso;

protected:
    virtual void OnPossess(APawn* Corpo) override;

private:
    UPROPERTY() TObjectPtr<AActor> Alvo;
    FVector Fim = FVector::ZeroVector;
    bool bParcial = false, bSemCaminho = false;
};
// fim: cabecalho
