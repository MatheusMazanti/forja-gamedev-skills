#pragma once
#include "UObject.h"
class ULocalPlayer : public UObject // doc: Runtime/Engine/ULocalPlayer
{
public:
    template <class T> static T* GetSubsystem(const ULocalPlayer* LocalPlayer) { return nullptr; }
    template <class T> T* GetSubsystem() const { return nullptr; }
};
