// trecho: movimento
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "PuloSimulado.h"
#include "MovimentoEmRede.generated.h"

/** O pulo é decidido dentro do passo de movimento: o servidor refaz a mesma conta, com o mesmo pedido e o mesmo tempo. */
UCLASS()
class UMovimentoEmRede : public UCharacterMovementComponent
{
    GENERATED_BODY()
public:
    // Os números: iguais no cliente e no servidor.
    FPuloSimulado Pulo;
    FDashSimulado Dash;
    float Corrida = 1.6f; // vezes MaxWalkSpeed

    // Só estes são para o personagem chamar. Agachar já vem pronto na engine.
    void ApertarPulo() { Botao.bApertou = Botao.bSegurando = true; }
    void SoltarPulo() { Botao.bSegurando = false; }
    void Correr(bool bSim) { Botao.bCorrendo = bSim; }
    void PedirDash() { Botao.bDash = true; }

    virtual float GetGravityZ() const override { return Estado.bNoDash ? 0.f : -Pulo.GravidadeDe(Velocity.Z); }
    virtual float GetMaxSpeed() const override { return Super::GetMaxSpeed() * (Pedido.bCorrendo && !IsCrouching() ? Corrida : 1.f); }
    virtual void CalcVelocity(float DeltaTime, float Friction, bool bFluid, float BrakingDeceleration) override;
    virtual FNetworkPredictionData_Client* GetPredictionData_Client() const override;

protected:
    virtual void ControlledCharacterMove(const FVector& InputVector, float DeltaSeconds) override;
    virtual void UpdateCharacterStateBeforeMovement(float DeltaSeconds) override;
    virtual void UpdateFromCompressedFlags(uint8 Flags) override;
    virtual bool ClientUpdatePositionAfterServerUpdate() override;

private:
    friend class FMovimentoGuardado;
    FPedidoDePulo Botao;       // o que a mão está fazendo agora
    FPedidoDePulo Pedido;      // o do passo que está rodando: do botão, da rede ou da repetição
    FEstadoDoPulo Estado;
    FRepeticaoDoPulo Repeticao;
};
// fim: movimento
