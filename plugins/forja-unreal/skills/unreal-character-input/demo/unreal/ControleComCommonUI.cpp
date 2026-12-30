// trecho: controle-common-corpo
#include "ControleComCommonUI.h"
#include "TelaComFoco.h"

void AControleComCommonUI::AbrirMenu()
{
    if (Tela || !TelaDePausa) { return; }
    UTelaComFoco* Nova = CreateWidget<UTelaComFoco>(this, TelaDePausa);
    if (!Nova) { return; } // TelaDePausa não é filha de TelaComFoco
    Tela = Nova;
    Nova->OnDeactivated().AddUObject(this, &AControleComCommonUI::AoDesativarTela);
    SetPause(true);
    Nova->AddToPlayerScreen();
    Nova->ActivateWidget();
}

void AControleComCommonUI::FecharMenu()
{
    if (UTelaComFoco* Aberta = Cast<UTelaComFoco>(Tela)) { Aberta->DeactivateWidget(); }
}

// Pelo botão Continuar ou pelo de voltar, que o Common UI trata sozinho: os dois acabam aqui.
void AControleComCommonUI::AoDesativarTela()
{
    UUserWidget* Fechada = Tela;
    Tela = nullptr;
    SetPause(false);
    if (Fechada) { Fechada->RemoveFromParent(); }
}
// fim: controle-common-corpo
