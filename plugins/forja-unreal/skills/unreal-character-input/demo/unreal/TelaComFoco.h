// trecho: tela
#pragma once
#include "CoreMinimal.h"
#include "CommonActivatableWidget.h"
#include "TelaComFoco.generated.h"

/** Com Common UI: a tela ativa diz quem recebe a entrada e onde nasce o foco. Os Widget Blueprints do HUD e dos menus são filhos desta. */
UCLASS(Abstract)
class UTelaComFoco : public UCommonActivatableWidget
{
    GENERATED_BODY()
public:
    virtual TOptional<FUIInputConfig> GetDesiredInputConfig() const override
    {
        return bMenu ? FUIInputConfig(ECommonInputMode::Menu, EMouseCaptureMode::NoCapture) : FUIInputConfig(ECommonInputMode::Game, EMouseCaptureMode::CapturePermanently);
    }

protected:
    virtual UWidget* NativeGetDesiredFocusTarget() const override { return Primeiro; }

    UPROPERTY(EditDefaultsOnly, Category = "Entrada") bool bMenu = true; // desligue no HUD, que fica ativo o jogo todo
    UPROPERTY(meta = (BindWidgetOptional)) TObjectPtr<UWidget> Primeiro; // o botão com este nome recebe o foco
};
// fim: tela
