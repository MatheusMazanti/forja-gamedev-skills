#pragma once
#include "InputAction.h"
#include "InputCoreTypes.h"
struct FEnhancedActionKeyMapping // doc: Plugins/EnhancedInput/FEnhancedActionKeyMapping
{
    TObjectPtr<const UInputAction> Action;
    FKey Key;
    TArray<TObjectPtr<UInputModifier>> Modifiers;
    TArray<TObjectPtr<UInputTrigger>> Triggers;
    FName GetMappingName() const;
    const FText& GetDisplayName() const;
    bool IsPlayerMappable() const;
};
