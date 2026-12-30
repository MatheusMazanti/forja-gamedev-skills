#pragma once
#include "Subsystems/Subsystem.h"
#include "GameFramework/InputSettings.h"
#include "Misc/CoreMiscDefines.h"
class UInputDeviceSubsystem : public USubsystem // doc: Runtime/Engine/UInputDeviceSubsystem
{
public:
    static UInputDeviceSubsystem* Get();
    FForjaDelegado<const FPlatformUserId, const FInputDeviceId> OnInputHardwareDeviceChanged;
    FHardwareDeviceIdentifier GetMostRecentlyUsedHardwareDevice(const FPlatformUserId InUserId) const;
    FInputDeviceId GetMostRecentlyUsedInputDeviceId(const FPlatformUserId InUserId, const EHardwareDevicePrimaryType OfType) const;
};
