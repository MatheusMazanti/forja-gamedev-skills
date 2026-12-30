// trecho: aparelho-corpo
#include "AparelhoDoJogador.h"
#include "Engine/LocalPlayer.h"
#include "FamiliaDeBotoes.h"
#include "Framework/Application/SlateApplication.h"
#include "GameFramework/InputDeviceSubsystem.h"

void UAparelhoDoJogador::Initialize(FSubsystemCollectionBase& Colecao)
{
    Super::Initialize(Colecao);
    Familia = FName(TEXT("teclado"));
    if (UInputDeviceSubsystem* Aparelhos = UInputDeviceSubsystem::Get()) { Aparelhos->OnInputHardwareDeviceChanged.AddDynamic(this, &UAparelhoDoJogador::AoTrocar); }
    IPlatformInputDeviceMapper::Get().GetOnInputDeviceConnectionChange().AddUObject(this, &UAparelhoDoJogador::AoLigarOuDesligar);
    if (FSlateApplication::IsInitialized()) { FSlateApplication::Get().OnApplicationActivationStateChanged().AddUObject(this, &UAparelhoDoJogador::AoMudarOFoco); }
}

void UAparelhoDoJogador::Deinitialize()
{
    if (UInputDeviceSubsystem* Aparelhos = UInputDeviceSubsystem::Get()) { Aparelhos->OnInputHardwareDeviceChanged.RemoveDynamic(this, &UAparelhoDoJogador::AoTrocar); }
    IPlatformInputDeviceMapper::Get().GetOnInputDeviceConnectionChange().RemoveAll(this);
    if (FSlateApplication::IsInitialized()) { FSlateApplication::Get().OnApplicationActivationStateChanged().RemoveAll(this); }
    Super::Deinitialize();
}

void UAparelhoDoJogador::AoTrocar(const FPlatformUserId Quem, const FInputDeviceId Qual)
{
    if (Quem != GetLocalPlayer()->GetPlatformUserId()) { return; } // o outro jogador da mesma tela
    const FHardwareDeviceIdentifier Id = UInputDeviceSubsystem::Get()->GetMostRecentlyUsedHardwareDevice(Quem);
    const FName Nova = FFamiliaDeBotoes::De(Id.HardwareDeviceIdentifier.ToString(), Id.PrimaryDeviceType == EHardwareDevicePrimaryType::Gamepad, Id.PrimaryDeviceType == EHardwareDevicePrimaryType::Touch);
    if (Nova == Familia) { return; }
    Familia = Nova;
    AoMudar.Broadcast();
}

void UAparelhoDoJogador::AoLigarOuDesligar(EInputDeviceConnectionState Estado, FPlatformUserId Quem, FInputDeviceId Qual)
{
    if (Estado != EInputDeviceConnectionState::Disconnected || Quem != GetLocalPlayer()->GetPlatformUserId()) { return; }
    const UInputDeviceSubsystem* Aparelhos = UInputDeviceSubsystem::Get();
    const bool bUsandoControle = Aparelhos->GetMostRecentlyUsedHardwareDevice(Quem).PrimaryDeviceType == EHardwareDevicePrimaryType::Gamepad;
    // Só o que está em uso: o segundo controle, guardado na gaveta, não pausa o jogo de ninguém.
    if (bUsandoControle && Aparelhos->GetMostRecentlyUsedInputDeviceId(Quem, EHardwareDevicePrimaryType::Gamepad) == Qual) { AoSumir.Broadcast(); }
}

void UAparelhoDoJogador::AoMudarOFoco(const bool bAtivo) { if (!bAtivo) { AoSumir.Broadcast(); } }
// fim: aparelho-corpo
