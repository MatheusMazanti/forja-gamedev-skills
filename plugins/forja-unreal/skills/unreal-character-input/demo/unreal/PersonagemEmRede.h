// trecho: personagem
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "UObject/SoftObjectPath.h"
#include "PersonagemEmRede.generated.h"

class UInputAction;
class UMovimentoEmRede;
struct FInputActionValue;

UCLASS()
class APersonagemEmRede : public ACharacter
{
    GENERATED_BODY()
public:
    APersonagemEmRede(const FObjectInitializer& Inicializador);

protected:
    virtual void SetupPlayerInputComponent(UInputComponent* Entrada) override;

    // Os caminhos são os que criar_entrada.py usa. Um Blueprint filho pode trocar.
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputAction> Mover = TSoftObjectPtr<UInputAction>(FSoftObjectPath(TEXT("/Game/Entrada/IA_Mover.IA_Mover")));
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputAction> Pular = TSoftObjectPtr<UInputAction>(FSoftObjectPath(TEXT("/Game/Entrada/IA_Pular.IA_Pular")));

private:
    void AoMover(const FInputActionValue& Valor);
    void AoApertarPulo();
    void AoSoltarPulo();

    UPROPERTY() TObjectPtr<UMovimentoEmRede> Movimento;
};
// fim: personagem
