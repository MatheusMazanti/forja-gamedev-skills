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
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputAction> Agachar = TSoftObjectPtr<UInputAction>(FSoftObjectPath(TEXT("/Game/Entrada/IA_Agachar.IA_Agachar")));
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputAction> Correr = TSoftObjectPtr<UInputAction>(FSoftObjectPath(TEXT("/Game/Entrada/IA_Correr.IA_Correr")));
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputAction> Dash = TSoftObjectPtr<UInputAction>(FSoftObjectPath(TEXT("/Game/Entrada/IA_Dash.IA_Dash")));

private:
    void AoMover(const FInputActionValue& Valor);
    void AoApertarPulo();
    void AoSoltarPulo();
    void AoAgachar();
    void AoLevantar();
    void AoCorrer();
    void AoPararDeCorrer();
    void AoPedirDash();

    UPROPERTY() TObjectPtr<UMovimentoEmRede> Movimento;
};
// fim: personagem
