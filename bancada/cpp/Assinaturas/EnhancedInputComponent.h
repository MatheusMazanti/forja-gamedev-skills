#pragma once
#include "Components/InputComponent.h"
#include "InputAction.h"
struct FEnhancedInputActionEventBinding { uint32 GetHandle() const; };
class UEnhancedInputComponent : public UInputComponent // doc: Plugins/EnhancedInput/UEnhancedInputComponent
{
public:
    template <class U> FEnhancedInputActionEventBinding& BindAction(const UInputAction* Action, ETriggerEvent TriggerEvent, U* Object, void (U::*Func)());
    template <class U> FEnhancedInputActionEventBinding& BindAction(const UInputAction* Action, ETriggerEvent TriggerEvent, U* Object, void (U::*Func)(const FInputActionValue&));
    template <class U> FEnhancedInputActionEventBinding& BindAction(const UInputAction* Action, ETriggerEvent TriggerEvent, U* Object, void (U::*Func)(const FInputActionInstance&));
};
