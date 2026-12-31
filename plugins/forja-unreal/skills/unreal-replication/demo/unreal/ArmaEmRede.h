// trecho: arma
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Engine/HitResult.h"
#include "Engine/NetSerialization.h"
#include "Engine/TimerHandle.h"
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
    /** A tecla de recarregar chama. O pente enche no servidor, passado o tempo. */
    UFUNCTION(BlueprintCallable, Category = "Arma") void Recarregar();
    /** Para caixa de munição e prêmio, que já rodam no servidor. No cliente, o nó não faz nada e não avisa. */
    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly, Category = "Arma") void Municiar(int32 Quantas) { Balas += FMath::Max(0, Quantas); }

    /** Clarão, som e rastro. Quem atira ouve na hora; os outros, quando o servidor confirma. */
    UPROPERTY(BlueprintAssignable, Category = "Arma") FAoDispararEmRede AoDisparar;

protected:
    virtual void BeginPlay() override;

    /** Só no servidor. Viu é o relógio do servidor que o atirador enxergava: serve para voltar os alvos no tempo. */
    virtual FHitResult Acertar(const FVector& De, const FVector& Ate, double Viu) const;

    UPROPERTY(EditDefaultsOnly, Category = "Arma") float Dano = 20.f;
    UPROPERTY(EditDefaultsOnly, Category = "Arma") float TirosPorSegundo = 10.f;
    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Arma") int32 Pente = 30;
    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Arma") float TempoDeRecarga = 1.8f; // s
    UPROPERTY(Replicated, BlueprintReadOnly, Category = "Arma") int32 Balas = 0;

private:
    UFUNCTION(Server, Reliable, WithValidation) void ServerAtirar(const FVector_NetQuantize& Origem, const FVector_NetQuantizeNormal& Direcao, double Viu);
    UFUNCTION(Server, Reliable) void ServerRecarregar();
    UFUNCTION(NetMulticast, Unreliable) void MulticastDisparo(const FVector_NetQuantize& De, const FVector_NetQuantize& Ate);
    FHitResult Tracar(const FVector& De, const FVector& Ate) const;
    void EncherPente() { Balas = FMath::Max(Balas, Pente); }

    FRegrasDoTiro Regras;  // no servidor
    FTimerHandle Recarga;  // no servidor
    FCadencia NaMao;       // na máquina de quem joga
    double ProntaEm = 0.;  // na máquina de quem joga: até lá, está recarregando
};
// fim: arma
