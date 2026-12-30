// trecho: personagem-corpo
#include "PersonagemComCamera.h"
#include "BracoDeTerceiraPessoa.h"
#include "Camera/CameraComponent.h"
#include "Engine/World.h"
#include "EnhancedInputComponent.h"
#include "GameFramework/Controller.h"
#include "InputAction.h"
#include "InputActionValue.h"
#include "PerseguicaoDoVeiculo.h"

APersonagemComCamera::APersonagemComCamera(const FObjectInitializer& Inicializador)
    : Super(Inicializador)
{
    bUseControllerRotationYaw = false; // a câmera gira livre; quem vira o corpo é o movimento
    Braco = CreateDefaultSubobject<UBracoDeTerceiraPessoa>(TEXT("Braco"));
    Braco->SetupAttachment(RootComponent);
    Braco->SetRelativeLocation(FVector(0., 0., 60.)); // do centro da cápsula até a altura da cabeça
    Lente = CreateDefaultSubobject<UCameraComponent>(TEXT("Lente"));
    Lente->SetupAttachment(Braco, USpringArmComponent::SocketName);
    Lente->SetFieldOfView(static_cast<float>(FPerseguicaoDoVeiculo::Horizontal(60., 16. / 9.)));
}

void APersonagemComCamera::SetupPlayerInputComponent(UInputComponent* Entrada)
{
    Super::SetupPlayerInputComponent(Entrada);
    if (UEnhancedInputComponent* Melhorada = Cast<UEnhancedInputComponent>(Entrada))
    {
        Melhorada->BindAction(OlharMouse, ETriggerEvent::Triggered, this, &APersonagemComCamera::AoOlharMouse);
        Melhorada->BindAction(OlharAnalogico, ETriggerEvent::Triggered, this, &APersonagemComCamera::AoOlharAnalogico);
    }
}

void APersonagemComCamera::AoOlharMouse(const FInputActionValue& Valor) { Girar(Olhar.DoMouse(Valor.Get<FVector2D>())); }
void APersonagemComCamera::AoOlharAnalogico(const FInputActionValue& Valor) { Girar(Olhar.DoAnalogico(Valor.Get<FVector2D>(), GetWorld()->GetDeltaSeconds())); }

// Direto no controle, e não com AddControllerYawInput: aquela função ainda multiplica pelas escalas antigas do projeto.
void APersonagemComCamera::Girar(const FVector2D& Graus) { if (AController* Quem = GetController()) { Quem->SetControlRotation(Olhar.Girar(Quem->GetControlRotation(), Graus)); } }
// fim: personagem-corpo
