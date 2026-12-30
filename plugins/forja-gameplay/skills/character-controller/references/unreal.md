# Character controller na Unreal

**Prova:** não executado aqui; confirme na sua versão. Escrito para a Unreal 5.

Na Unreal, quem move é o `CharacterMovementComponent` do `ACharacter`. Não escreva outro: configure o que existe, calcule a gravidade pela altura e pelo tempo e some o que falta, a memória do botão e a tolerância de borda. Assim a rede e a navegação continuam funcionando.

## Personagem.h

```cpp
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "Personagem.generated.h"

UCLASS()
class APersonagem : public ACharacter
{
    GENERATED_BODY()
public:
    APersonagem();
    virtual void Tick(float Dt) override;
    virtual void Landed(const FHitResult& Hit) override;

    void ApertarPulo();
    void SoltarPulo();

protected:
    virtual void BeginPlay() override;
    virtual bool CanJumpInternal_Implementation() const override;
    virtual void OnJumped_Implementation() override;

    UPROPERTY(EditAnywhere, Category = "Pulo") float Altura = 220.f;       // cm
    UPROPERTY(EditAnywhere, Category = "Pulo") float AteTopo = 0.36f;      // s
    UPROPERTY(EditAnywhere, Category = "Pulo") float Queda = 0.28f;        // s: menor que a subida
    UPROPERTY(EditAnywhere, Category = "Pulo") float AlturaMinima = 70.f;  // cm, soltando cedo
    UPROPERTY(EditAnywhere, Category = "Pulo") float Borda = 0.10f;        // s
    UPROPERTY(EditAnywhere, Category = "Pulo") float Memoria = 0.12f;      // s

private:
    float TempoNoAr = 0.f, TempoBotao = 0.f;
    bool bPulou = false, bSegurando = false;
};
```

## Personagem.cpp

```cpp
#include "Personagem.h"
#include "GameFramework/CharacterMovementComponent.h"

APersonagem::APersonagem()
{
    PrimaryActorTick.bCanEverTick = true;
    UCharacterMovementComponent* M = GetCharacterMovement();
    M->MaxWalkSpeed = 500.f;
    M->MaxAcceleration = 5000.f;             // 500 cm/s em 0,10 s
    M->BrakingDecelerationWalking = 6250.f;  // para em 0,08 s
    M->GroundFriction = 8.f;
    M->AirControl = 0.8f;
    M->bOrientRotationToMovement = true;
    bUseControllerRotationYaw = false;
}

void APersonagem::BeginPlay()
{
    Super::BeginPlay();
    GetCharacterMovement()->JumpZVelocity = 2.f * Altura / AteTopo;
}

void APersonagem::Tick(float Dt)
{
    Super::Tick(Dt);
    UCharacterMovementComponent* M = GetCharacterMovement();
    const float GMundo = -GetWorld()->GetGravityZ(); // 980 no projeto novo
    const float Tempo = M->Velocity.Z > 0.f ? AteTopo : Queda;
    M->GravityScale = 2.f * Altura / (Tempo * Tempo) / GMundo;

    TempoNoAr = M->IsFalling() ? TempoNoAr + Dt : 0.f;
    TempoBotao = FMath::Max(0.f, TempoBotao - Dt);
    if (TempoBotao > 0.f && CanJump()) { Jump(); }
    if (bPulou && !bSegurando)
    {
        const float VMinima = FMath::Sqrt(2.f * 2.f * Altura / (AteTopo * AteTopo) * AlturaMinima);
        M->Velocity.Z = FMath::Min(M->Velocity.Z, VMinima);
    }
}

void APersonagem::ApertarPulo() { TempoBotao = Memoria; bSegurando = true; }
void APersonagem::SoltarPulo() { bSegurando = false; StopJumping(); }

// Deixa pular pouco depois de sair da borda andando. Quem já pulou não ganha um segundo pulo.
bool APersonagem::CanJumpInternal_Implementation() const
{
    const bool bNaBorda = GetCharacterMovement()->IsFalling() && !bPulou && TempoNoAr <= Borda;
    return Super::CanJumpInternal_Implementation() || bNaBorda;
}

void APersonagem::OnJumped_Implementation()
{
    Super::OnJumped_Implementation();
    bPulou = true;
    TempoBotao = 0.f; // sem isto, um aperto vira dois pulos
}

void APersonagem::Landed(const FHitResult& Hit)
{
    Super::Landed(Hit);
    bPulou = false;
    StopJumping();
}
```

Ligue `ApertarPulo` ao evento *Started* e `SoltarPulo` ao *Completed* da ação de pulo no Enhanced Input.

## Conferir no editor

- Console: `p.VisualizeMovement 1` mostra velocidade e modo de movimento sobre o personagem.
- Grave `GetActorLocation().Z` ao sair do chão e o maior valor até pousar: a diferença é `Altura`, com 2% de margem.
- `t.MaxFPS 30` e depois `t.MaxFPS 120`: a altura não pode mudar de forma visível.

## Só na Unreal

- **`JumpZVelocity` sozinho não define a altura.** Ela depende também de `GravityScale` e da gravidade do mundo.
- **`JumpMaxHoldTime` maior que zero** estica o pulo enquanto o botão está apertado e estraga a conta. Deixe em 0 e use a altura mínima acima.
- **Mudar a gravidade no `Tick` em jogo em rede** diverge entre cliente e servidor. Nesse caso, leve a conta para uma classe filha de `UCharacterMovementComponent`.
