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
    virtual void BeginPlay() override;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Replicated, Category = "Item") FName Tipo;
    UPROPERTY(EditAnywhere, Category = "Item") int32 ComecaCom = 1;
    UPROPERTY(BlueprintReadOnly, Replicated, Category = "Item") int32 Quantos = 0; // o que resta. Sem EditAnywhere: se voltasse ao valor da classe, quem entra depois leria o da fase
};
// fim: item
