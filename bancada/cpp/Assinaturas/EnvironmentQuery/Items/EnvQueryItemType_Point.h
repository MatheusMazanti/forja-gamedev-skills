#pragma once
#include "EnvironmentQuery/EnvQueryTypes.h"
class UEnvQueryItemType_Point : public UObject // doc: Runtime/AIModule/UEnvQueryItemType_Point
{
public:
    static void SetContextHelper(FEnvQueryContextData& ContextData, const FVector& SinglePoint);
};
