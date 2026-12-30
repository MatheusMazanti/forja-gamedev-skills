// trecho: corpo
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
// fim: corpo
