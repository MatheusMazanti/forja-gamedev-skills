#pragma once
#include "Components/ActorComponent.h"
class AAIController; class UBlackboardComponent;
class UBrainComponent : public UActorComponent // doc: Runtime/AIModule/UBrainComponent
{
public:
    virtual void StartLogic();
    virtual void RestartLogic();
    virtual void StopLogic(const FString& Reason);
    AAIController* GetAIOwner() const;
    UBlackboardComponent* GetBlackboardComponent();
    const UBlackboardComponent* GetBlackboardComponent() const;
};
