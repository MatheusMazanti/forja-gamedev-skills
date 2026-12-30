// trecho: remapeador-corpo
#include "RemapeadorDeTeclas.h"
#include "Engine/LocalPlayer.h"
#include "EnhancedInputSubsystems.h"
#include "TrocaDeTecla.h"
#include "UserSettings/EnhancedInputUserSettings.h"

UEnhancedInputUserSettings* URemapeadorDeTeclas::Ajustes() const
{
    const auto* Entradas = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(GetLocalPlayer());
    return Entradas ? Entradas->GetUserSettings() : nullptr; // nulo: falta Enable User Settings
}

bool URemapeadorDeTeclas::Trocar(FName Linha, FKey Nova, FName& JaUsadaEm)
{
    JaUsadaEm = NAME_None;
    UEnhancedInputUserSettings* A = Ajustes();
    if (!A) { UE_LOG(LogTemp, Error, TEXT("Trocar: ligue Enable User Settings em Project Settings, Enhanced Input")); }
    if (!A || !Nova.IsValid()) { return false; }
    // A pausa não se remapeia: sem ela, o jogador fica sem menu.
    TArray<FTeclaUsada> Mapa = {{FName(TEXT("Pausar")), EKeys::Escape.GetFName(), false, 0}, {FName(TEXT("Pausar")), EKeys::Gamepad_Special_Right.GetFName(), true, 1}};
    for (const auto& Par : A->GetActiveKeyProfile()->GetPlayerMappingRows())
    {
        for (const FPlayerKeyMapping& M : Par.Value.Mappings)
        {
            Mapa.Add({Par.Key, M.GetCurrentKey().GetFName(), M.GetCurrentKey().IsGamepadKey(), static_cast<int32>(M.GetSlot())});
        }
    }
    const FTrocaDeTecla Troca = FTrocaDeTecla::Decidir(Linha, Nova.GetFName(), Nova.IsGamepadKey(), Mapa);
    JaUsadaEm = Troca.Conflito;
    if (!JaUsadaEm.IsNone()) { return false; }

    FMapPlayerKeyArgs Pedido;
    Pedido.MappingName = Linha;
    Pedido.Slot = static_cast<EPlayerMappableKeySlot>(Troca.Vaga);
    Pedido.NewKey = Nova;
    FGameplayTagContainer Falha;
    A->MapPlayerKey(Pedido, Falha);
    if (!Falha.IsEmpty()) { UE_LOG(LogTemp, Error, TEXT("Trocar %s: a engine recusou, %s"), *Linha.ToString(), *Falha.ToString()); return false; } // nome de linha errado, por exemplo
    A->ApplySettings();
    A->AsyncSaveSettings(); // sem isto, a troca some ao fechar o jogo
    return true;
}

void URemapeadorDeTeclas::Restaurar()
{
    if (UEnhancedInputUserSettings* A = Ajustes()) { A->GetActiveKeyProfile()->ResetToDefault(); A->ApplySettings(); A->AsyncSaveSettings(); }
}

FKey URemapeadorDeTeclas::TeclaDe(FName Linha, bool bControle) const
{
    if (const UEnhancedInputUserSettings* A = Ajustes())
    {
        for (const auto& Par : A->GetActiveKeyProfile()->GetPlayerMappingRows())
        {
            if (Par.Key != Linha) { continue; }
            for (const FPlayerKeyMapping& M : Par.Value.Mappings) { if (M.GetCurrentKey().IsGamepadKey() == bControle) { return M.GetCurrentKey(); } }
        }
    }
    return FKey();
}
// fim: remapeador-corpo
