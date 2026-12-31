#pragma once
#include "Perception/AISenseConfig.h"
class UAISenseConfig_Sight : public UAISenseConfig // doc: Runtime/AIModule/UAISenseConfig_Sight
{
public:
    float SightRadius = 3000.f, LoseSightRadius = 3500.f, PeripheralVisionAngleDegrees = 90.f, AutoSuccessRangeFromLastSeenLocation = -1.f, PointOfViewBackwardOffset = 0.f, NearClippingRadius = 0.f;
    FAISenseAffiliationFilter DetectionByAffiliation;
};
