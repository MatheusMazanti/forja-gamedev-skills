// trecho: cabecalho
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
// fim: cabecalho
