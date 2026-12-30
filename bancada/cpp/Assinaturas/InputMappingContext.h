#pragma once
#include "EnhancedActionKeyMapping.h"
class UInputMappingContext : public UDataAsset // doc: Plugins/EnhancedInput/UInputMappingContext
{
public:
    FEnhancedActionKeyMapping& MapKey(const UInputAction* Action, FKey ToKey);
    const TArray<FEnhancedActionKeyMapping>& GetMappings() const;
};
