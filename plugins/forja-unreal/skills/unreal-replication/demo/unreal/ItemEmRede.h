// trecho: item
#pragma once
#include "CoreMinimal.h"
#include "ObjetoDeUso.h"
#include "ItemEmRede.generated.h"

UCLASS()
class AItemEmRede : public AObjetoDeUso
{
    GENERATED_BODY()
public:
    AItemEmRede();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
    virtual void Usar(APawn* Quem) override;
    void Encher(FName QualTipo, int32 Quanto); // só no servidor

protected:
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Replicated, Category = "Item") FName Tipo;
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Replicated, Category = "Item") int32 Quantos = 1;
};
// fim: item
