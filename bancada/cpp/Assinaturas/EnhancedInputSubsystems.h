#pragma once
#include "InputMappingContext.h"
class IEnhancedInputSubsystemInterface // doc: Plugins/EnhancedInput/IEnhancedInputSubsystemInterface
{
public:
    virtual ~IEnhancedInputSubsystemInterface() = default;
    virtual void AddMappingContext(const UInputMappingContext* MappingContext, int32 Priority);
    virtual void RemoveMappingContext(const UInputMappingContext* MappingContext);
    virtual void ClearAllMappings();
};
class UEnhancedInputLocalPlayerSubsystem : public UObject, public IEnhancedInputSubsystemInterface {};
