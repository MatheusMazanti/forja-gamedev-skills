#pragma once
#include "Components/ActorComponent.h"
#include "Perception/AIPerceptionTypes.h"
class UAISense; class UAISenseConfig;
class UAIPerceptionComponent : public UActorComponent // doc: Runtime/AIModule/UAIPerceptionComponent
{
public:
    FForjaDelegado<AActor*, FAIStimulus> OnTargetPerceptionUpdated;
    FForjaDelegado<AActor*> OnTargetPerceptionForgotten;
    void ConfigureSense(UAISenseConfig& SenseConfig);
    void SetDominantSense(TSubclassOf<UAISense> InDominantSense);
    void GetCurrentlyPerceivedActors(TSubclassOf<UAISense> SenseToUse, TArray<AActor*>& OutActors) const;
    void GetKnownPerceivedActors(TSubclassOf<UAISense> SenseToUse, TArray<AActor*>& OutActors) const;
    void RequestStimuliListenerUpdate();
    void ForgetAll();
};
