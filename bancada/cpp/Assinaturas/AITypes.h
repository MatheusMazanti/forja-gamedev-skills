#pragma once
#include "UObject.h"
#include "NavigationData.h"
struct FAIRequestID { bool IsValid() const; }; // doc: Runtime/AIModule/FAIRequestID
struct FAIMoveRequest // doc: Runtime/AIModule/FAIMoveRequest
{
    FAIMoveRequest() = default;
    explicit FAIMoveRequest(const AActor* InGoalActor);
    explicit FAIMoveRequest(const FVector& InGoalLocation);
    FAIMoveRequest& SetAcceptanceRadius(float Radius);
    FAIMoveRequest& SetReachTestIncludesAgentRadius(bool bIncludeRadius);
    FAIMoveRequest& SetReachTestIncludesGoalRadius(bool bIncludeRadius);
    FAIMoveRequest& SetAllowPartialPath(bool bAllowPartial);
    FAIMoveRequest& SetProjectGoalLocation(bool bProject);
    FAIMoveRequest& SetCanStrafe(bool bStrafe);
};
