// trecho: arma
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Engine/HitResult.h"
#include "Engine/NetSerialization.h"
#include "RegrasDoPedido.h"
#include "ArmaEmRede.generated.h"

DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FAoDispararEmRede, FVector, De, FVector, Ate);

UCLASS(ClassGroup = (Rede), meta = (BlueprintSpawnableComponent))
class UArmaEmRede : public UActorComponent
{
    GENERATED_BODY()
public:
    UArmaEmRede();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

    /** Chame a cada quadro com o botão apertado: a cadência está aqui dentro. */
    UFUNCTION(BlueprintCallable, Category = "Arma") void Atirar();
    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly, Category = "Arma") void Municiar(int32 Quantas) { Balas += FMath::Max(0, Quantas); }

    /** Clarão, som e rastro. Quem atira ouve na hora; os outros, quando o servidor confirma. */
    UPROPERTY(BlueprintAssignable, Category = "Arma") FAoDispararEmRede AoDisparar;

protected:
    virtual void BeginPlay() override;

    /** Só no servidor. Viu é o relógio do servidor que o atirador enxergava: serve para voltar os alvos no tempo. */
    virtual FHitResult Acertar(const FVector& De, const FVector& Ate, double Viu) const;

    UPROPERTY(EditDefaultsOnly, Category = "Arma") float Dano = 20.f;
    UPROPERTY(EditDefaultsOnly, Category = "Arma") float TirosPorSegundo = 10.f;
    UPROPERTY(EditDefaultsOnly, Replicated, BlueprintReadOnly, Category = "Arma") int32 Balas = 30;

private:
    UFUNCTION(Server, Reliable, WithValidation) void ServerAtirar(const FVector_NetQuantize& Origem, const FVector_NetQuantizeNormal& Direcao, double Viu);
    UFUNCTION(NetMulticast, Unreliable) void MulticastDisparo(const FVector_NetQuantize& De, const FVector_NetQuantize& Ate);
    FHitResult Tracar(const FVector& De, const FVector& Ate) const;

    FRegrasDoTiro Regras;  // no servidor
    FCadencia NaMao;       // na máquina de quem joga
};
// fim: arma
