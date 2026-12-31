// trecho: controle
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/PlayerController.h"
#include "UObject/SoftObjectPath.h"
#include "ControleDoJogador.generated.h"

class UInputAction;
class UInputMappingContext;
class UUserWidget;

/** Um por jogador. Continua vivo quando o personagem morre: por isso os contextos e o menu moram aqui, e não no personagem. */
UCLASS()
class AControleDoJogador : public APlayerController
{
    GENERATED_BODY()
public:
    UFUNCTION(BlueprintCallable, Category = "Menu") virtual void AbrirMenu();
    UFUNCTION(BlueprintCallable, Category = "Menu") virtual void FecharMenu(); // o botão Continuar da tela chama esta

protected:
    virtual void SetupInputComponent() override;

    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputMappingContext> NoJogo = TSoftObjectPtr<UInputMappingContext>(FSoftObjectPath(TEXT("/Game/Entrada/IMC_Jogo.IMC_Jogo")));
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputMappingContext> NoMenu = TSoftObjectPtr<UInputMappingContext>(FSoftObjectPath(TEXT("/Game/Entrada/IMC_Menu.IMC_Menu")));
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputAction> Pausar = TSoftObjectPtr<UInputAction>(FSoftObjectPath(TEXT("/Game/Entrada/IA_Pausar.IA_Pausar")));
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputAction> Voltar = TSoftObjectPtr<UInputAction>(FSoftObjectPath(TEXT("/Game/Entrada/IA_Voltar.IA_Voltar")));
    UPROPERTY(EditDefaultsOnly, Category = "Menu") TSubclassOf<UUserWidget> TelaDePausa; // um Widget Blueprint, com Is Focusable ligado e Desired Focus Widget no primeiro botão
    UPROPERTY() TObjectPtr<UUserWidget> Tela;

private:
    void Trocar(UInputMappingContext* Sai, UInputMappingContext* Entra);
};
// fim: controle
