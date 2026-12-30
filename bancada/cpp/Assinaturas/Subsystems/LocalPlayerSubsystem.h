#pragma once
#include "Subsystems/Subsystem.h"
#include "Engine/LocalPlayer.h"
class ULocalPlayerSubsystem : public USubsystem { public: template <class T = ULocalPlayer> T* GetLocalPlayer() const { return nullptr; } }; // doc: Runtime/Engine/ULocalPlayerSubsystem
