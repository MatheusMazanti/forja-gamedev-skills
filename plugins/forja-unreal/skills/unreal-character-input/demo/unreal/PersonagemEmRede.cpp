// trecho: personagem-corpo
#include "PersonagemEmRede.h"
#include "EnhancedInputComponent.h"
#include "InputAction.h"
#include "InputActionValue.h"
#include "MovimentoEmRede.h"

APersonagemEmRede::APersonagemEmRede(const FObjectInitializer& Inicializador)
    : Super(Inicializador.SetDefaultSubobjectClass<UMovimentoEmRede>(ACharacter::CharacterMovementComponentName))
{
    Movimento = Cast<UMovimentoEmRede>(GetCharacterMovement());
    Movimento->MaxWalkSpeed = 500.f;
    Movimento->MaxAcceleration = 5000.f;            // 500 cm/s em 0,10 s
    Movimento->BrakingDecelerationWalking = 6250.f; // para em 0,08 s
    Movimento->BrakingFrictionFactor = 0.f;         // sem isto o atrito se soma, e ele para em 0,05 s
    Movimento->AirControl = 0.8f;
    Movimento->bOrientRotationToMovement = true;
    bUseControllerRotationYaw = false;
}

void APersonagemEmRede::SetupPlayerInputComponent(UInputComponent* Entrada)
{
    Super::SetupPlayerInputComponent(Entrada);
    if (UEnhancedInputComponent* Melhorada = Cast<UEnhancedInputComponent>(Entrada))
    {
        Melhorada->BindAction(Mover.LoadSynchronous(), ETriggerEvent::Triggered, this, &APersonagemEmRede::AoMover);
        Melhorada->BindAction(Pular.LoadSynchronous(), ETriggerEvent::Started, this, &APersonagemEmRede::AoApertarPulo);
        Melhorada->BindAction(Pular.LoadSynchronous(), ETriggerEvent::Completed, this, &APersonagemEmRede::AoSoltarPulo);
    }
}

void APersonagemEmRede::AoMover(const FInputActionValue& Valor)
{
    const FVector2D Eixo = Valor.Get<FVector2D>();
    const FRotator Olhar(0., GetControlRotation().Yaw, 0.); // só o giro: olhar para baixo não pode frear o passo
    AddMovementInput(Olhar.RotateVector(FVector::ForwardVector), static_cast<float>(Eixo.Y));
    AddMovementInput(Olhar.RotateVector(FVector::RightVector), static_cast<float>(Eixo.X));
}

void APersonagemEmRede::AoApertarPulo() { Movimento->ApertarPulo(); }
void APersonagemEmRede::AoSoltarPulo() { Movimento->SoltarPulo(); }
// fim: personagem-corpo
