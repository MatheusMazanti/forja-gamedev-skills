#pragma once
#include "Perception/AISenseConfig.h"
class UAISenseConfig_Hearing : public UAISenseConfig // doc: Runtime/AIModule/UAISenseConfig_Hearing
{
public:
    float HearingRange = 3000.f;
    FAISenseAffiliationFilter DetectionByAffiliation;
};
