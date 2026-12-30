#pragma once
#include "EnvironmentQuery/EnvQueryTypes.h"
class UEnvQueryContext : public UObject // doc: Runtime/AIModule/UEnvQueryContext
{
public:
    virtual void ProvideContext(FEnvQueryInstance& QueryInstance, FEnvQueryContextData& ContextData) const;
};
