#pragma once
#include "UObject.h"
#include "Engine/DataAsset.h"
#include "InputActionValue.h"
class UInputModifier; class UInputTrigger; class UPlayerMappableKeySettings;
class UInputAction : public UDataAsset // doc: Plugins/EnhancedInput/UInputAction
{
public:
    bool bTriggerWhenPaused = false, bConsumeInput = true;
    TArray<TObjectPtr<UInputTrigger>> Triggers;
    TArray<TObjectPtr<UInputModifier>> Modifiers;
    const TObjectPtr<UPlayerMappableKeySettings>& GetPlayerMappableKeySettings() const;
};
struct FInputActionInstance { FInputActionValue GetValue() const; float GetElapsedTime() const; float GetTriggeredTime() const; }; // doc: Plugins/EnhancedInput/FInputActionInstance
enum class ETriggerEvent : uint8 { None = 0, Triggered = 1, Started = 2, Ongoing = 4, Canceled = 8, Completed = 16 }; // doc: Plugins/EnhancedInput/ETriggerEvent
