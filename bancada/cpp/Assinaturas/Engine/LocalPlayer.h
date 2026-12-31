#pragma once
#include "UObject.h"
#include "Misc/CoreMiscDefines.h"
class ULocalPlayer : public UObject // doc: Runtime/Engine/ULocalPlayer
{
public:
    FPlatformUserId GetPlatformUserId() const;
    int32 GetControllerId() const;
    template <class T> static T* GetSubsystem(const ULocalPlayer* LocalPlayer) { return nullptr; }
    template <class T> T* GetSubsystem() const { return nullptr; }
};
