#pragma once
#include "InputMappingContext.h"
class UEnhancedInputUserSettings;
struct FModifyContextOptions { bool bIgnoreAllPressedKeysUntilRelease = true, bForceImmediately = false, bNotifyUserSettings = false; }; // doc: Plugins/EnhancedInput/FModifyContextOptions
class IEnhancedInputSubsystemInterface // doc: Plugins/EnhancedInput/IEnhancedInputSubsystemInterface
{
public:
    virtual ~IEnhancedInputSubsystemInterface() = default;
    virtual void AddMappingContext(const UInputMappingContext* MappingContext, int32 Priority, const FModifyContextOptions& Options = FModifyContextOptions());
    virtual void RemoveMappingContext(const UInputMappingContext* MappingContext, const FModifyContextOptions& Options = FModifyContextOptions());
    virtual void ClearAllMappings();
    virtual bool HasMappingContext(const UInputMappingContext* MappingContext) const;
    virtual UEnhancedInputUserSettings* GetUserSettings() const;
    virtual TArray<FKey> QueryKeysMappedToAction(const UInputAction* Action) const;
    virtual void InjectInputForAction(const UInputAction* Action, FInputActionValue RawValue, const TArray<UInputModifier*>& Modifiers, const TArray<UInputTrigger*>& Triggers);
};
class UEnhancedInputLocalPlayerSubsystem : public UObject, public IEnhancedInputSubsystemInterface {}; // doc: Plugins/EnhancedInput/UEnhancedInputLocalPlayerSubsyst-
