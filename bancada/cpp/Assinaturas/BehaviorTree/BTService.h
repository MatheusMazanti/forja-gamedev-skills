#pragma once
#include "BehaviorTree/BTNode.h"
#define INIT_SERVICE_NODE_NOTIFY_FLAGS() (void)0
class UBTService : public UBTNode // doc: Runtime/AIModule/UBTService + guia:unreal-engine-behavior-tree-node-reference-services
{
protected:
    float Interval = 0.5f, RandomDeviation = 0.1f;
    virtual void TickNode(UBehaviorTreeComponent& OwnerComp, uint8* NodeMemory, float DeltaSeconds);
};
