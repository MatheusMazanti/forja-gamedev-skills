#pragma once
#include "UObject.h"
struct FEnvQueryResult { TWeakObjectPtr<UObject> Owner; bool IsSuccessful() const; FVector GetItemAsLocation(int32 Index) const; }; // doc: Runtime/AIModule/FEnvQueryResult
struct FEnvQueryInstance : FEnvQueryResult {}; // doc: Runtime/AIModule/FEnvQueryInstance
struct FEnvQueryContextData {}; // doc: Runtime/AIModule/FEnvQueryContextData
