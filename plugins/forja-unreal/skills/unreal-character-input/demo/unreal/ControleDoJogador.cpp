// trecho: controle-corpo
#include "ControleDoJogador.h"
#include "Blueprint/UserWidget.h"
#include "Engine/LocalPlayer.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "InputAction.h"
#include "InputMappingContext.h"
#include "UserSettings/EnhancedInputUserSettings.h"

void AControleDoJogador::SetupInputComponent()
{
    Super::SetupInputComponent();
    auto* Entradas = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(GetLocalPlayer());
    if (!Entradas) { return; }
    // Registrar faz as teclas aparecerem na tela de controles. Precisa de Enable User Settings; sem ele, vem nulo.
    if (UEnhancedInputUserSettings* Ajustes = Entradas->GetUserSettings()) { Ajustes->RegisterInputMappingContext(NoJogo.LoadSynchronous()); }
    Entradas->AddMappingContext(NoJogo.LoadSynchronous(), 0);

    if (UEnhancedInputComponent* Melhorada = Cast<UEnhancedInputComponent>(InputComponent))
    {
        Melhorada->BindAction(Pausar.LoadSynchronous(), ETriggerEvent::Started, this, &AControleDoJogador::AbrirMenu);
        Melhorada->BindAction(Voltar.LoadSynchronous(), ETriggerEvent::Started, this, &AControleDoJogador::FecharMenu);
    }
}

void AControleDoJogador::Trocar(UInputMappingContext* Sai, UInputMappingContext* Entra)
{
    auto* Entradas = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(GetLocalPlayer());
    if (!Entradas) { return; }
    FModifyContextOptions Opcoes;
    Opcoes.bIgnoreAllPressedKeysUntilRelease = true; // o Esc que abriu não fecha, e a tecla do menu não vira pulo
    Entradas->RemoveMappingContext(Sai, Opcoes);
    Entradas->AddMappingContext(Entra, 0, Opcoes);
}

void AControleDoJogador::AbrirMenu()
{
    if (Tela || !TelaDePausa) { return; }
    Trocar(NoJogo.LoadSynchronous(), NoMenu.LoadSynchronous());
    SetPause(true); // em rede, tire: o pedido vai ao servidor e pode parar a partida de todos
    Tela = CreateWidget<UUserWidget>(this, TelaDePausa);
    Tela->AddToPlayerScreen();
    SetInputMode(FInputModeGameAndUI()); // só interface (UIOnly) deixaria o Enhanced Input sem o botão de voltar
    SetShowMouseCursor(true);
    Tela->SetFocus(); // sem foco, o controle não anda no menu
}

void AControleDoJogador::FecharMenu()
{
    if (!Tela) { return; }
    Tela->RemoveFromParent();
    Tela = nullptr;
    SetInputMode(FInputModeGameOnly());
    SetShowMouseCursor(false);
    SetPause(false);
    Trocar(NoMenu.LoadSynchronous(), NoJogo.LoadSynchronous());
}
// fim: controle-corpo
