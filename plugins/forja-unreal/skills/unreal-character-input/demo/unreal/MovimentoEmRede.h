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
    FPuloSimulado Pulo; // os números: iguais no cliente e no servidor

    // Só estes dois são para o personagem chamar.
    void ApertarPulo() { Botao.bApertou = Botao.bSegurando = true; }
    void SoltarPulo() { Botao.bSegurando = false; }

    virtual float GetGravityZ() const override { return -Pulo.GravidadeDe(Velocity.Z); }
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
