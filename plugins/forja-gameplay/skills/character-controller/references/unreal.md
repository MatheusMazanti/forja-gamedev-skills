# Character controller na Unreal

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9, com o Enhanced Input.

Na Unreal, quem move é o `CharacterMovementComponent` do `ACharacter`. Não escreva outro: responda aos pontos em que ele pergunta (gravidade, limite de queda e velocidade no chão) e some o que falta, a memória do botão e a tolerância de borda. A navegação, a escada e a rampa continuam por conta da engine.

**O jogo tem rede?** Comece por `unreal-character-input`: lá o pulo é decidido dentro do movimento, e o servidor concorda. O que está aqui é para um jogador, ou para vários na mesma máquina.

Copie os seis arquivos para `Source/<SeuJogo>/`. No `<SeuJogo>.Build.cs`, `PublicDependencyModuleNames` precisa de `Core`, `CoreUObject`, `Engine`, `InputCore` e `EnhancedInput`. Os testes, [PuloTestes.cpp](../demo/unreal/PuloTestes.cpp) e [CorridaTestes.cpp](../demo/unreal/CorridaTestes.cpp), vão para o mesmo módulo e aparecem no *Session Frontend* como `Forja.Pulo` e `Forja.Corrida`.

## As contas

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
    float QuedaMaxima = 2200.f; // cm/s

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

```cpp demo/unreal/ContaDaCorrida.h#corrida
#pragma once
#include "CoreMinimal.h"

/** Velocidade no chão: arrancar, parar e virar, cada um no seu tempo. */
struct FContaDaCorrida
{
    float AteMaxima = 0.10f, AteParar = 0.08f, ParaVirar = 0.08f; // s

    FVector Passo(const FVector& Atual, const FVector& Alvo, double Maxima, float Dt)
    {
        const bool bParar = Alvo.IsNearlyZero();
        if (!bParar && Atual.SizeSquared() > 100. && (Atual.GetSafeNormal() | Alvo.GetSafeNormal()) < 0.7) { bVirando = true; } // e continua até o alvo: a segunda metade também é virada
        else if (bParar || Atual.Equals(Alvo)) { bVirando = false; }
        const float Tempo = bParar ? AteParar : bVirando ? ParaVirar * 0.5f : AteMaxima; // virar muda o dobro da velocidade
        const FVector Falta = Alvo - Atual;
        const double Cabe = Maxima / Tempo * Dt;
        return Falta.Size() <= Cabe ? Alvo : Atual + Falta.GetSafeNormal() * Cabe;
    }

private:
    bool bVirando = false;
};
```

Os números ficam no código. Para ajustar no editor, sem recompilar, troque `struct` por `USTRUCT()`, ponha `GENERATED_BODY()` dentro, `UPROPERTY(EditAnywhere)` em cada número e `#include "ContaDoPulo.generated.h"` por último. Depois marque `Conta` e `Corrida` com `UPROPERTY(EditAnywhere)` no componente.

## O movimento, sem Tick

O componente pergunta a gravidade a cada passo. Respondendo pela velocidade, a subida e a queda saem com o tempo pedido. No chão, ele pergunta a próxima velocidade:

```cpp demo/unreal/MovimentoComPulo.h#movimento
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "ContaDaCorrida.h"
#include "ContaDoPulo.h"
#include "MovimentoComPulo.generated.h"

/** O movimento da engine com as nossas contas nos três pontos em que ele pergunta: gravidade, queda e velocidade no chão. */
UCLASS()
class UMovimentoComPulo : public UCharacterMovementComponent
{
    GENERATED_BODY()
public:
    FContaDoPulo Conta;
    FContaDaCorrida Corrida;

    virtual float GetGravityZ() const override { return -Conta.GravidadeDe(static_cast<float>(Velocity.Z)); }
    virtual FVector NewFallVelocity(const FVector& InitialVelocity, const FVector& Gravity, float DeltaTime) const override;
    virtual void CalcVelocity(float DeltaTime, float Friction, bool bFluid, float BrakingDeceleration) override;
};
```

```cpp demo/unreal/MovimentoComPulo.cpp#movimento-corpo
#include "MovimentoComPulo.h"
#include "GameFramework/Character.h"

FVector UMovimentoComPulo::NewFallVelocity(const FVector& InitialVelocity, const FVector& Gravity, float DeltaTime) const
{
    FVector Nova = Super::NewFallVelocity(InitialVelocity, Gravity, DeltaTime);
    Nova.Z = FMath::Max(Nova.Z, static_cast<double>(-Conta.QuedaMaxima));
    return Nova;
}

void UMovimentoComPulo::CalcVelocity(float DeltaTime, float Friction, bool bFluid, float BrakingDeceleration)
{
    const ACharacter* Dono = GetCharacterOwner();
    const bool bPeloCaminho = !GetLastUpdateRequestedVelocity().IsZero(); // clicar para andar: o navmesh pede velocidade, e não aceleração
    if (!Dono || !Dono->IsPlayerControlled() || bPeloCaminho || !IsMovingOnGround()) // no ar, na IA e no caminho do navmesh, vale a conta da engine
    {
        Super::CalcVelocity(DeltaTime, Friction, bFluid, BrakingDeceleration);
        return;
    }
    const FVector Alvo = GetCurrentAcceleration().GetSafeNormal() * (GetMaxSpeed() * ComputeAnalogInputModifier()); // meio analógico, meia velocidade
    Velocity = Corrida.Passo(Velocity, Alvo, GetMaxSpeed(), DeltaTime);
}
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
#include "InputAction.h"
#include "InputActionValue.h"
#include "InputMappingContext.h"
#include "MovimentoComPulo.h"

APersonagem::APersonagem(const FObjectInitializer& Inicializador)
    : Super(Inicializador.SetDefaultSubobjectClass<UMovimentoComPulo>(ACharacter::CharacterMovementComponentName))
{
    PrimaryActorTick.bCanEverTick = true;
    Movimento = Cast<UMovimentoComPulo>(GetCharacterMovement());
    Movimento->MaxWalkSpeed = 500.f;
    Movimento->MaxAcceleration = 5000.f; // no ar; no chão, quem manda é Corrida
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
2. Crie um *Input Mapping Context* com as teclas das duas. Em `IA_Mover`: D sem nada, A com *Negate*, W com *Swizzle Input Axis Values*, S com os dois, e *Gamepad Left Thumbstick 2D-Axis* com *Dead Zone*.
3. Crie um Blueprint filho de `Personagem`, preencha *Mapa*, *Mover* e *Pular* na categoria *Controles* e ponha a malha.
4. No *Game Mode*, escolha esse Blueprint em *Default Pawn Class*.

`unreal-character-input` traz um script que cria os passos 1 e 2 sem clicar.

## Conferir no editor

- Console: `p.VisualizeMovement 1` mostra velocidade e modo de movimento sobre o personagem.
- Grave `GetActorLocation().Z` ao sair do chão e o maior valor até pousar: a diferença é `Altura`, com 2% de margem.
- `t.MaxFPS 30` e depois `t.MaxFPS 120`: a altura não pode mudar de forma visível.
- Corra e inverta: `GetVelocity()` vai de 500 a −500 em 0,08 s, 5 quadros a 60 por segundo.

## Só na Unreal

- **`JumpZVelocity` sozinho não define a altura.** Ela depende também da gravidade.
- **`JumpMaxHoldTime` maior que zero** estica o pulo enquanto o botão está apertado e estraga a conta. Deixe em 0 e use a altura mínima acima.
- **Os ajustes de fábrica não dão os tempos que parecem.** Com `MaxAcceleration` em 5000 e a máxima em 500, a arrancada leva 0,10 s, mas virar leva 0,16 s, porque o componente usa a mesma aceleração. E `BrakingDecelerationWalking` se soma ao atrito: 6250 pararia em 0,05 s, e não em 0,08. É por isso que `CalcVelocity` foi trocada. As contas são da fórmula do componente (conhecimento, não medido no editor).
- **Gelo e lama:** com `Corrida`, `GroundFriction` deixa de valer no chão para o jogador. Mude `AteParar` e `AteMaxima` no piso escorregadio.
- **`GetGravityZ` alta no chão** também aumenta a força com que o personagem empurra para baixo caixas com física. Se elas afundarem, baixe `StandingDownwardForceScale`.
- **Em rede, isto é só para um jogador.** A borda, a memória, o corte do pulo e a virada são decididos na máquina de quem joga, e o servidor não os conhece: ele corrige a posição. Na simulação de `unreal-character-input`, com 100 ms de ping, o pulo da borda termina em um puxão de 1,7 m.
