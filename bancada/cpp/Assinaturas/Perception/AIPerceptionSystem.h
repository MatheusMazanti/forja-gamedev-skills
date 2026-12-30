#pragma once
#include "Perception/AISense.h"
#include "Perception/AIPerceptionTypes.h"
class UAIPerceptionSystem : public UObject // doc: Runtime/AIModule/UAIPerceptionSystem
{
public:
    static TSubclassOf<UAISense> GetSenseClassForStimulus(UObject* WorldContextObject, const FAIStimulus& Stimulus);
};
