# Character controller na Unreal

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9, com o Enhanced Input.

Na Unreal, quem move é o `CharacterMovementComponent` do `ACharacter`. Não escreva outro: configure o que existe, calcule a gravidade pela altura e pelo tempo e some o que falta, a memória do botão e a tolerância de borda. A navegação, a escada e a rampa continuam por conta da engine.

Copie os cinco arquivos para `Source/<SeuJogo>/`. No `<SeuJogo>.Build.cs`, `PublicDependencyModuleNames` precisa de `Core`, `CoreUObject`, `Engine`, `InputCore` e `EnhancedInput`.

## A conta

```cpp demo/unreal/ContaDoPulo.h#conta
#pragma once
#include "CoreMinimal.h"

/** Pulo por altura e tempo, com tolerância de borda e memória do botão. Só conta: nada daqui conhece o personagem. */
struct FContaDoPulo
{
    float Altura = 220.f;       // cm
    float AteTopo = 0.36f;      // s
    float Queda = 0.28f;        // s: menor que a subida
    float AlturaMinima = 70.f;  // cm, soltando o botão cedo
    float Borda = 0.10f;        // s em que ainda dá para pular depois de sair do chão
    float Memoria = 0.12f;      // s em que o botão apertado cedo continua valendo

    float VelocidadeDoPulo() const { return 2.f * Altura / AteTopo; }
    float GravidadeDe(float VelocidadeZ) const { const float T = VelocidadeZ > 0.f ? AteTopo : Queda; return 2.f * Altura / (T * T); }
    float VelocidadeAoSoltar() const { return FMath::Sqrt(2.f * GravidadeDe(1.f) * AlturaMinima); }

    void Apertar() { TempoBotao = Memoria; }

    /** Uma vez por passo, antes de mover. Devolve true quando é hora de pular. */
    bool Passo(bool bNoChao, float Dt)
    {
        if (bNoChao) { TempoNoAr = 0.f; bPulou = false; } else { TempoNoAr += Dt; }
        const bool bPode = !bPulou && (bNoChao || TempoNoAr <= Borda);
        const bool bPula = TempoBotao > 0.f && bPode;
        TempoBotao = FMath::Max(0.f, TempoBotao - Dt);
        if (bPula) { TempoBotao = 0.f; bPulou = true; } // sem zerar os dois, um aperto vira dois pulos
        return bPula;
    }

private:
    float TempoNoAr = 0.f, TempoBotao = 0.f;
    bool bPulou = false;
};
```

## A gravidade certa, sem Tick

O componente pergunta a gravidade a cada passo. Respondendo pela velocidade, a subida e a queda saem com o tempo pedido:

```cpp demo/unreal/MovimentoComPulo.h#movimento
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "ContaDoPulo.h"
#include "MovimentoComPulo.generated.h"

/** A gravidade depende só da velocidade: menor na subida, maior na queda. Não precisa de Tick. */
UCLASS()
class UMovimentoComPulo : public UCharacterMovementComponent
{
    GENERATED_BODY()
public:
    FContaDoPulo Conta;
    virtual float GetGravityZ() const override { return -Conta.GravidadeDe(static_cast<float>(Velocity.Z)); }
};
```

## O personagem

```cpp demo/unreal/Personagem.h#cabecalho
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "Personagem.generated.h"

class UInputAction;
class UInputMappingContext;
class UMovimentoComPulo;
struct FInputActionValue;

UCLASS()
class APersonagem : public ACharacter
{
    GENERATED_BODY()
public:
    APersonagem(const FObjectInitializer& Inicializador);
    virtual void Tick(float Dt) override;
    virtual void SetupPlayerInputComponent(UInputComponent* Entrada) override;
    virtual void NotifyControllerChanged() override;

protected:
    virtual void BeginPlay() override;
    virtual bool CanJumpInternal_Implementation() const override;
    virtual void OnJumped_Implementation() override;

    UPROPERTY(EditDefaultsOnly, Category = "Controles") TObjectPtr<UInputMappingContext> Mapa;
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TObjectPtr<UInputAction> Mover;
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TObjectPtr<UInputAction> Pular;

private:
    void AoMover(const FInputActionValue& Valor);
    void AoApertar();
    void AoSoltar();

    UPROPERTY() TObjectPtr<UMovimentoComPulo> Movimento;
    bool bHoraDePular = false, bSegurando = false, bSubindoDoPulo = false;
};
```

```cpp demo/unreal/Personagem.cpp#corpo
#include "Personagem.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "Engine/LocalPlayer.h"
#include "GameFramework/PlayerController.h"
#include "InputActionValue.h"
#include "MovimentoComPulo.h"

APersonagem::APersonagem(const FObjectInitializer& Inicializador)
    : Super(Inicializador.SetDefaultSubobjectClass<UMovimentoComPulo>(ACharacter::CharacterMovementComponentName))
{
    PrimaryActorTick.bCanEverTick = true;
    Movimento = Cast<UMovimentoComPulo>(GetCharacterMovement());
    Movimento->MaxWalkSpeed = 500.f;
    Movimento->MaxAcceleration = 5000.f;             // 500 cm/s em 0,10 s
    Movimento->BrakingDecelerationWalking = 6250.f;  // para em 0,08 s
    Movimento->AirControl = 0.8f;
    Movimento->bOrientRotationToMovement = true;
    bUseControllerRotationYaw = false;
}

void APersonagem::BeginPlay()
{
    Super::BeginPlay();
    Movimento->JumpZVelocity = Movimento->Conta.VelocidadeDoPulo();
}

void APersonagem::Tick(float Dt)
{
    Super::Tick(Dt);
    bHoraDePular = Movimento->Conta.Passo(Movimento->IsMovingOnGround(), Dt);
    if (bHoraDePular) { Jump(); }
    if (Movimento->Velocity.Z <= 0.) { bSubindoDoPulo = false; }
    if (bSubindoDoPulo && !bSegurando) { Movimento->Velocity.Z = FMath::Min(Movimento->Velocity.Z, Movimento->Conta.VelocidadeAoSoltar()); }
}

// A conta já decidiu, com a tolerância de borda e a memória do botão. Sem isto, a engine recusa o pulo de quem acabou de sair da borda.
bool APersonagem::CanJumpInternal_Implementation() const { return bHoraDePular || Super::CanJumpInternal_Implementation(); }

void APersonagem::OnJumped_Implementation()
{
    Super::OnJumped_Implementation();
    bHoraDePular = false;
    bSubindoDoPulo = true;
}

void APersonagem::NotifyControllerChanged()
{
    Super::NotifyControllerChanged();
    if (const APlayerController* Jogador = Cast<APlayerController>(GetController()))
    {
        if (auto* Entradas = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(Jogador->GetLocalPlayer())) { Entradas->AddMappingContext(Mapa, 0); }
    }
}

void APersonagem::SetupPlayerInputComponent(UInputComponent* Entrada)
{
    Super::SetupPlayerInputComponent(Entrada);
    if (UEnhancedInputComponent* Melhorada = Cast<UEnhancedInputComponent>(Entrada))
    {
        Melhorada->BindAction(Mover, ETriggerEvent::Triggered, this, &APersonagem::AoMover);
        Melhorada->BindAction(Pular, ETriggerEvent::Started, this, &APersonagem::AoApertar);
        Melhorada->BindAction(Pular, ETriggerEvent::Completed, this, &APersonagem::AoSoltar);
    }
}

void APersonagem::AoMover(const FInputActionValue& Valor)
{
    const FVector2D Eixo = Valor.Get<FVector2D>();
    const FRotator Olhar(0., GetControlRotation().Yaw, 0.); // só o giro: olhar para baixo não pode frear o passo
    AddMovementInput(Olhar.RotateVector(FVector::ForwardVector), static_cast<float>(Eixo.Y));
    AddMovementInput(Olhar.RotateVector(FVector::RightVector), static_cast<float>(Eixo.X));
}

void APersonagem::AoApertar() { Movimento->Conta.Apertar(); bSegurando = true; }
void APersonagem::AoSoltar() { bSegurando = false; }
```

## No editor

1. Crie duas *Input Action*: `IA_Mover`, com valor *Axis2D (Vector2D)*, e `IA_Pular`, *Digital (bool)*.
2. Crie um *Input Mapping Context* com as teclas das duas. Em W e S, use os modificadores *Swizzle* e *Negate* para o eixo Y.
3. Crie um Blueprint filho de `Personagem`, preencha *Mapa*, *Mover* e *Pular* na categoria *Controles* e ponha a malha.
4. No *Game Mode*, escolha esse Blueprint em *Default Pawn Class*.

## Conferir no editor

- Console: `p.VisualizeMovement 1` mostra velocidade e modo de movimento sobre o personagem.
- Grave `GetActorLocation().Z` ao sair do chão e o maior valor até pousar: a diferença é `Altura`, com 2% de margem.
- `t.MaxFPS 30` e depois `t.MaxFPS 120`: a altura não pode mudar de forma visível.
- `PuloTestes.cpp`, copiado para o mesmo módulo, aparece no *Session Frontend* como `Forja.Pulo`.

## Só na Unreal

- **`JumpZVelocity` sozinho não define a altura.** Ela depende também da gravidade.
- **`JumpMaxHoldTime` maior que zero** estica o pulo enquanto o botão está apertado e estraga a conta. Deixe em 0 e use a altura mínima acima.
- **Em rede, isto é só para um jogador.** A borda, a memória e o corte do pulo são decididos na máquina de quem joga, e o servidor não os conhece: ele corrige a posição. Leve essa decisão para o componente de movimento antes de publicar com multiplayer.
