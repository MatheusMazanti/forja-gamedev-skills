// trecho: porta
#pragma once
#include "CoreMinimal.h"
#include "ObjetoDeUso.h"
#include "PortaNoTempo.h"
#include "PortaEmRede.generated.h"

class UStaticMeshComponent;

UCLASS()
class APortaEmRede : public AObjetoDeUso
{
    GENERATED_BODY()
public:
    APortaEmRede();
    virtual void Tick(float Dt) override;
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
    virtual void Usar(APawn* Quem) override;

protected:
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Porta") TObjectPtr<UStaticMeshComponent> Folha; // a malha, com o pivô na dobradiça
    UPROPERTY(EditAnywhere, Category = "Porta") float Angulo = 95.f;   // graus
    UPROPERTY(EditAnywhere, Category = "Porta") float Duracao = 0.4f;  // s

private:
    UFUNCTION() void OnRep_Estado();

    UPROPERTY(EditAnywhere, Category = "Porta", ReplicatedUsing = OnRep_Estado) FPortaNoTempo Estado; // os dois campos viajam juntos
};
// fim: porta
