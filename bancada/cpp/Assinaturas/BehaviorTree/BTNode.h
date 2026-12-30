#pragma once
#include "BehaviorTree/BehaviorTreeComponent.h"
class UBehaviorTree;
class UBTNode : public UObject // doc: Runtime/AIModule/UBTNode
{
public:
    FString NodeName;
    virtual void InitializeFromAsset(UBehaviorTree& Asset);
    UBlackboardData* GetBlackboardAsset() const;
    virtual FString GetStaticDescription() const;
};
