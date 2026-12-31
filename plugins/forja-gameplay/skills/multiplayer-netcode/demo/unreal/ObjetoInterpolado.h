// trecho: interpolado
#pragma once
#include "CoreMinimal.h"
#include "Engine/NetSerialization.h"
#include "GameFramework/Actor.h"
#include "LinhaDoTempo.h"
#include "ObjetoInterpolado.generated.h"

/** Uma notícia do servidor. Os três campos chegam juntos, porque estão na mesma struct. */
USTRUCT()
struct FNoticiaDeLugar
{
    GENERATED_BODY()

    UPROPERTY() double Quando = 0.;
    UPROPERTY() FVector_NetQuantize10 Onde;
    UPROPERTY() float Giro = 0.f;
};

/** Para o que o servidor move e não é Character: elevador, barco, drone, caixa empurrada. No servidor, mova como quiser; nos clientes, ele desliza. */
UCLASS()
class AObjetoInterpolado : public AActor
{
    GENERATED_BODY()
public:
    AObjetoInterpolado();
    virtual void Tick(float Dt) override;
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

protected:
    UPROPERTY(EditDefaultsOnly, Category = "Rede") double Atraso = 0.1; // s

private:
    UFUNCTION() void OnRep_Noticia();

    UPROPERTY(ReplicatedUsing = OnRep_Noticia) FNoticiaDeLugar Noticia;
    FLinhaDoTempo Linha;
};
// fim: interpolado
