#pragma once
#include "CoreMinimal.h"
struct FKey // doc: Runtime/InputCore/FKey
{
    FKey() = default;
    FKey(const FName InName) : Forja_Nome(InName) {}
    bool IsValid() const { return !Forja_Nome.IsNone(); }
    bool IsGamepadKey() const { return Forja_Nome.ToString().Contains(TEXT("Gamepad_")); }
    bool IsMouseButton() const;
    bool IsTouch() const;
    bool IsAnalog() const;
    FText GetDisplayName(bool bLongDisplayName = true) const;
    FName GetFName() const { return Forja_Nome; }
    bool operator==(const FKey& O) const { return Forja_Nome == O.Forja_Nome; }
private:
    FName Forja_Nome;
};
struct EKeys // doc: Runtime/InputCore/EKeys
{
    static inline const FKey Escape{FName(TEXT("Escape"))}, SpaceBar{FName(TEXT("SpaceBar"))}, W{FName(TEXT("W"))}, A{FName(TEXT("A"))}, S{FName(TEXT("S"))}, D{FName(TEXT("D"))};
    static inline const FKey Gamepad_FaceButton_Bottom{FName(TEXT("Gamepad_FaceButton_Bottom"))}, Gamepad_Special_Right{FName(TEXT("Gamepad_Special_Right"))}, Gamepad_Left2D{FName(TEXT("Gamepad_Left2D"))};
};
