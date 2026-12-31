#pragma once
#include "GameFramework/Controller.h"
#include "Engine/EngineBaseTypes.h"
#include "Misc/CoreMiscDefines.h"
class ULocalPlayer; class APlayerCameraManager; class UCameraShakeBase;
struct FInputModeDataBase {}; // doc: Runtime/Engine/FInputModeDataBase
struct FInputModeGameOnly : FInputModeDataBase {}; // doc: Runtime/Engine/FInputModeGameOnly
struct FInputModeGameAndUI : FInputModeDataBase { FInputModeGameAndUI& SetHideCursorDuringCapture(bool InHideCursorDuringCapture); }; // doc: Runtime/Engine/FInputModeGameAndUI
enum class ECameraShakePlaySpace : uint8 { CameraLocal, World, UserDefined }; // doc: Runtime/Engine/ECameraShakePlaySpace
class APlayerController : public AController // doc: Runtime/Engine/APlayerController
{
public:
    ULocalPlayer* GetLocalPlayer() const;
    bool IsPaused() const;
    void ClientTravel(const FString& URL, ETravelType TravelType, bool bSeamless = false, FGuid MapPackageGuid = FGuid());
    virtual bool SetPause(bool bPause);
    TObjectPtr<APlayerCameraManager> PlayerCameraManager;
    virtual void SetupInputComponent();
    virtual void SetInputMode(const FInputModeDataBase& InData);
    void SetShowMouseCursor(bool bShow);
    virtual void FlushPressedKeys();
    FPlatformUserId GetPlatformUserId() const;
    void ClientStartCameraShake(TSubclassOf<UCameraShakeBase> Shake, float Scale = 1.f, ECameraShakePlaySpace PlaySpace = ECameraShakePlaySpace::CameraLocal, FRotator UserPlaySpaceRot = FRotator::ZeroRotator);
    virtual void SetViewTargetWithBlend(AActor* NewViewTarget, float BlendTime = 0.f);
    virtual void ActivateTouchInterface(class UTouchInterface* NewTouchInterface);
    virtual void SetVirtualJoystickVisibility(bool bVisible);
};
