#pragma once
#include "UObject.h"
#include "BehaviorTree/BlackboardData.h"
#include "UObject/Class.h"
namespace EBTNodeResult { enum Type : int { Succeeded, Failed, Aborted, InProgress }; } // lido em Runtime/AIModule/EBTNodeResult__Type
struct FBlackboardKeySelector // doc: Runtime/AIModule/FBlackboardKeySelector
{
    FName SelectedKeyName;
    void AddObjectFilter(UObject* Owner, FName PropertyName, TSubclassOf<UObject> AllowedClass);
    void AddVectorFilter(UObject* Owner, FName PropertyName);
    void AddBoolFilter(UObject* Owner, FName PropertyName);
    void AddFloatFilter(UObject* Owner, FName PropertyName);
    void AddEnumFilter(UObject* Owner, FName PropertyName, class UEnum* AllowedEnum);
    void ResolveSelectedKey(const UBlackboardData& BlackboardAsset);
};
#ifndef GET_MEMBER_NAME_CHECKED
#define GET_MEMBER_NAME_CHECKED(Classe, Membro) ((void)sizeof(((Classe*)nullptr)->Membro), FName(TEXT(#Membro)))
#endif
