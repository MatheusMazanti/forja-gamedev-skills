#pragma once
#include "Perception/AIPerceptionTypes.h"
class UAISense;
class UAISenseConfig : public UObject // doc: Runtime/AIModule/UAISenseConfig
{
public:
    void SetMaxAge(const float NewMaxAge);
    void SetStartsEnabled(bool bEnabled);
    virtual TSubclassOf<UAISense> GetSenseImplementation() const;
};
