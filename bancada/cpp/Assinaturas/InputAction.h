#pragma once
#include "UObject.h"
struct FInputActionValue // doc: Plugins/EnhancedInput/FInputActionValue
{
    template <class T> T Get() const { return T(); }
    float GetMagnitude() const;
};
class UInputAction : public UObject {}; // doc: Plugins/EnhancedInput/UInputAction
struct FInputActionInstance { FInputActionValue GetValue() const; float GetElapsedTime() const; float GetTriggeredTime() const; }; // doc: Plugins/EnhancedInput/FInputActionInstance
enum class ETriggerEvent : uint8 { None = 0, Triggered = 1, Started = 2, Ongoing = 4, Canceled = 8, Completed = 16 }; // doc: Plugins/EnhancedInput/ETriggerEvent
