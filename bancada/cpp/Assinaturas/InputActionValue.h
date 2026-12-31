#pragma once
#include "CoreMinimal.h"
struct FInputActionValue // doc: Plugins/EnhancedInput/FInputActionValue
{
    FInputActionValue() = default;
    explicit FInputActionValue(bool bInValue) {}
    FInputActionValue(float InValue) {}
    FInputActionValue(FVector2D InValue) {}
    template <class T> T Get() const { return T(); }
    float GetMagnitude() const;
};
