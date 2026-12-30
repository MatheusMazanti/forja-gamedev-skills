// trecho: personagem
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "OlharDaCamera.h"
#include "PersonagemComCamera.generated.h"

class UBracoDeTerceiraPessoa;
class UCameraComponent;
class UInputAction;
struct FInputActionValue;

/** Terceira pessoa com o olhar no mouse e no analógico. Troque a classe mãe pelo seu personagem. */
UCLASS()
class APersonagemComCamera : public ACharacter
{
    GENERATED_BODY()
public:
    APersonagemComCamera(const FObjectInitializer& Inicializador);

    FOlharDaCamera Olhar; // o menu escreve aqui: sensibilidade e inversão

protected:
    virtual void SetupPlayerInputComponent(UInputComponent* Entrada) override;

    // Duas ações, porque a conta é outra: o mouse entrega distância, e o analógico, velocidade. As duas são Axis2D.
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TObjectPtr<UInputAction> OlharMouse;     // Mouse XY 2D-Axis
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TObjectPtr<UInputAction> OlharAnalogico; // Gamepad Right Thumbstick 2D-Axis, com Dead Zone
    UPROPERTY(VisibleAnywhere, Category = "Camera") TObjectPtr<UBracoDeTerceiraPessoa> Braco;
    UPROPERTY(VisibleAnywhere, Category = "Camera") TObjectPtr<UCameraComponent> Lente;

private:
    void AoOlharMouse(const FInputActionValue& Valor);
    void AoOlharAnalogico(const FInputActionValue& Valor);
    void Girar(const FVector2D& Graus);
};
// fim: personagem
