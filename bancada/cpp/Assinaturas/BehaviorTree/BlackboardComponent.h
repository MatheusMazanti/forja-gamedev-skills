#pragma once
#include "Components/ActorComponent.h"
#include "BehaviorTree/BlackboardData.h"
class UBlackboardComponent : public UActorComponent // doc: Runtime/AIModule/UBlackboardComponent
{
public:
    void SetValueAsObject(const FName& KeyName, UObject* ObjectValue);
    void SetValueAsVector(const FName& KeyName, FVector VectorValue);
    void SetValueAsBool(const FName& KeyName, bool BoolValue);
    void SetValueAsFloat(const FName& KeyName, float FloatValue);
    void SetValueAsEnum(const FName& KeyName, uint8 EnumValue);
    UObject* GetValueAsObject(const FName& KeyName) const;
    FVector GetValueAsVector(const FName& KeyName) const;
    void ClearValue(const FName& KeyName);
};
