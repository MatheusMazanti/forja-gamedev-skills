// trecho: vida
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "RegraDeVida.h"
#include "VidaEmRede.generated.h"

class UDamageType;

DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FAoMudarVidaEmRede, float, Agora, float, Antes);

/** Serve no jogador, no inimigo e no barril. A morte não é outra variável: é a vida em zero. Assim as duas nunca chegam separadas. */
UCLASS(ClassGroup = (Rede), meta = (BlueprintSpawnableComponent))
class UVidaEmRede : public UActorComponent
{
    GENERATED_BODY()
public:
    UVidaEmRede();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

    static bool Morto(const AActor* Quem);
    UFUNCTION(BlueprintPure, Category = "Vida") float Quanta() const { return Vida; }
    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly, Category = "Vida") void Curar(float Quanto);

    /** Em todas as máquinas. A barra de vida, o som e a queda do corpo ligam aqui. */
    UPROPERTY(BlueprintAssignable, Category = "Vida") FAoMudarVidaEmRede AoMudar;

protected:
    virtual void BeginPlay() override;

private:
    UFUNCTION() void AoLevarDano(AActor* Ferido, float Dano, const UDamageType* Tipo, AController* Quem, AActor* Causa);
    UFUNCTION() void OnRep_Vida(float Antes); // a engine entrega o valor velho

    UPROPERTY(ReplicatedUsing = OnRep_Vida) float Vida = 100.f;
    FRegraDeVida Regra;
    double NasceuEm = 0.;
};
// fim: vida
