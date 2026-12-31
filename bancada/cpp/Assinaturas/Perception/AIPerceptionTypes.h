#pragma once
#include "UObject.h"
struct FAIStimulus // doc: Runtime/AIModule/FAIStimulus
{
    float Strength = 0.f;
    FVector StimulusLocation, ReceiverLocation;
    FName Tag;
    float GetAge() const;
    bool IsActive() const;
    bool IsExpired() const;
    bool WasSuccessfullySensed() const;
};
struct FAISenseAffiliationFilter // doc: Runtime/AIModule/FAISenseAffiliationFilter
{
    uint32 bDetectEnemies : 1, bDetectNeutrals : 1, bDetectFriendlies : 1;
};
