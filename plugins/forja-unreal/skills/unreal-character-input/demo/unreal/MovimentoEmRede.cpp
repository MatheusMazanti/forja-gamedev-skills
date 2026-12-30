// trecho: movimento-corpo
#include "MovimentoEmRede.h"
#include "GameFramework/Character.h"

static_assert(FPedidoDePulo::BitApertou == FSavedMove_Character::FLAG_Custom_0 && FPedidoDePulo::BitDash == FSavedMove_Character::FLAG_Custom_3);

/** Um passo do cliente, guardado até o servidor responder. */
class FMovimentoGuardado : public FSavedMove_Character
{
    FPedidoDePulo Pedido;
    FEstadoDoPulo Antes; // o estado no começo do passo

    static UMovimentoEmRede* De(const ACharacter* C) { return C->GetCharacterMovement<UMovimentoEmRede>(); }

public:
    virtual void Clear() override
    {
        FSavedMove_Character::Clear();
        Pedido = FPedidoDePulo(); Antes = FEstadoDoPulo(); // o objeto é reaproveitado
    }

    virtual void SetMoveFor(ACharacter* C, float InDeltaTime, FVector const& NewAccel, FNetworkPredictionData_Client_Character& ClientData) override
    {
        FSavedMove_Character::SetMoveFor(C, InDeltaTime, NewAccel, ClientData);
        Pedido = De(C)->Pedido;
        Antes = De(C)->Estado;
    }

    virtual uint8 GetCompressedFlags() const override { return static_cast<uint8>(FSavedMove_Character::GetCompressedFlags() | Pedido.Bits()); }

    virtual bool CanCombineWith(const FSavedMovePtr& NewMove, ACharacter* InCharacter, float MaxDelta) const override
    {
        const FPedidoDePulo& Novo = static_cast<const FMovimentoGuardado*>(NewMove.Get())->Pedido;
        const bool bIguais = !Pedido.bApertou && !Pedido.bDash && Pedido.Bits() == Novo.Bits(); // toque nunca se junta
        return bIguais && FSavedMove_Character::CanCombineWith(NewMove, InCharacter, MaxDelta);
    }

    virtual void CombineWith(const FSavedMove_Character* OldMove, ACharacter* InCharacter, APlayerController* PC, const FVector& OldStartLocation) override
    {
        FSavedMove_Character::CombineWith(OldMove, InCharacter, PC, OldStartLocation);
        Antes = De(InCharacter)->Estado = static_cast<const FMovimentoGuardado*>(OldMove)->Antes; // o corpo voltou ao começo do passo velho, e o pulo volta junto
    }

    virtual void PrepMoveFor(ACharacter* C) override
    {
        FSavedMove_Character::PrepMoveFor(C);
        De(C)->Repeticao.Preparar(De(C)->Estado, Antes);
    }
};

class FPrevisaoDoCliente : public FNetworkPredictionData_Client_Character
{
public:
    explicit FPrevisaoDoCliente(const UCharacterMovementComponent& Movimento) : FNetworkPredictionData_Client_Character(Movimento) {}
    virtual FSavedMovePtr AllocateNewMove() override { return FSavedMovePtr(new FMovimentoGuardado()); }
};

FNetworkPredictionData_Client* UMovimentoEmRede::GetPredictionData_Client() const
{
    if (!ClientPredictionData) { const_cast<UMovimentoEmRede*>(this)->ClientPredictionData = new FPrevisaoDoCliente(*this); } // quem apaga é a classe mãe
    return ClientPredictionData;
}

// Só na máquina de quem joga. Vem depois da repetição, que mexe em Pedido: por isso o botão mora em outra variável.
void UMovimentoEmRede::ControlledCharacterMove(const FVector& InputVector, float DeltaSeconds)
{
    Pedido = Botao;
    Botao.bApertou = Botao.bDash = false;
    Super::ControlledCharacterMove(InputVector, DeltaSeconds);
}

// No servidor, e no cliente durante a repetição.
void UMovimentoEmRede::UpdateFromCompressedFlags(uint8 Flags)
{
    Super::UpdateFromCompressedFlags(Flags);
    Pedido = FPedidoDePulo::De(Flags);
}

bool UMovimentoEmRede::ClientUpdatePositionAfterServerUpdate()
{
    Repeticao.Comecar();
    return Super::ClientUpdatePositionAfterServerUpdate();
}

void UMovimentoEmRede::CalcVelocity(float DeltaTime, float Friction, bool bFluid, float BrakingDeceleration)
{
    if (!Estado.bNoDash) { Super::CalcVelocity(DeltaTime, Friction, bFluid, BrakingDeceleration); } // no dash, nem atrito nem freio
}

// Em todas as máquinas que simulam, uma vez por passo, antes de mover.
void UMovimentoEmRede::UpdateCharacterStateBeforeMovement(float DeltaSeconds)
{
    Super::UpdateCharacterStateBeforeMovement(DeltaSeconds);
    ACharacter* Dono = GetCharacterOwner();
    const bool bEstavaNoDash = Estado.bNoDash;
    const float VelocidadeDoDash = Dash.Passo(Estado, Pedido.bDash && !IsCrouching(), DeltaSeconds);
    if (Estado.bNoDash)
    {
        if (!bEstavaNoDash) { Estado.Rumo = GetCurrentAcceleration().GetSafeNormal2D(); } // para onde o jogador aponta
        if (Estado.Rumo.IsZero()) { Estado.Rumo = Dono->GetActorForwardVector(); }
        Velocity = Estado.Rumo * VelocidadeDoDash; // com Z em zero: no ar, ele não cai
    }
    else if (bEstavaNoDash) { Velocity = Velocity.GetClampedToMaxSize(GetMaxSpeed()); } // no ar não há atrito: sem isto, ele segue voando

    if (Pulo.Passo(Estado, Pedido, IsMovingOnGround(), CanAttemptJump() && !Estado.bNoDash, DeltaSeconds, Velocity.Z))
    {
        SetMovementMode(MOVE_Falling);
        if (!Dono->bClientUpdating) { Dono->OnJumped(); } // na repetição, o som e a poeira não tocam de novo
    }
    Pedido.bApertou = Pedido.bDash = false; // o servidor pode andar de novo sem pedido novo
}
// fim: movimento-corpo
