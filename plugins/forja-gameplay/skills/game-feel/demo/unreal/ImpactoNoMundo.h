// trecho: impacto
#pragma once
#include "CoreMinimal.h"
#include "ContasDoImpacto.h"
#include "Subsystems/WorldSubsystem.h"
#include "ImpactoNoMundo.generated.h"

class AActor;

/** O evento único do golpe, e o único lugar do projeto que chama SetGlobalTimeDilation. A engine cria um por mundo. */
UCLASS()
class UImpactoNoMundo : public UTickableWorldSubsystem
{
    GENERATED_BODY()
public:
    /** Nivel: 0 leve, 1 médio, 2 forte. Chame no quadro do acerto. */
    UFUNCTION(BlueprintCallable, Category = "Impacto") void Bater(int32 Nivel, AActor* Alvo);
    UFUNCTION(BlueprintCallable, Category = "Impacto") void DefinirCameraLenta(float Escala); // 1 é o normal

    UPROPERTY(BlueprintReadWrite, Category = "Impacto") float ForcaDoTremor = 1.f; // opção do menu, de 0 a 1

    virtual void Tick(float DeltaTime) override;
    virtual TStatId GetStatId() const override { RETURN_QUICK_DECLARE_CYCLE_STAT(UImpactoNoMundo, STATGROUP_Tickables); }

private:
    void Aplicar(float DtReal);
    FEscalaDoTempo Tempo;
    float Aplicada = 1.f;
};
// fim: impacto
