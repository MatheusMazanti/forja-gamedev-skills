#pragma once
#include "StateTreeExecutionTypes.h"
#include "UObject/Class.h"
struct FStateTreeExecutionContext;
struct FStateTreeNodeBase // doc: Plugins/StateTreeModule/FStateTreeNodeBase
{
    virtual ~FStateTreeNodeBase() = default;
    virtual const UStruct* GetInstanceDataType() const;
};
struct FStateTreeTaskBase : FStateTreeNodeBase // doc: Plugins/StateTreeModule/FStateTreeTaskBase
{
    bool bShouldCallTick = true, bShouldStateChangeOnReselect = true;
    virtual EStateTreeRunStatus EnterState(FStateTreeExecutionContext& Context, const FStateTreeTransitionResult& Transition) const;
    virtual void ExitState(FStateTreeExecutionContext& Context, const FStateTreeTransitionResult& Transition) const;
    virtual EStateTreeRunStatus Tick(FStateTreeExecutionContext& Context, const float DeltaTime) const;
};
