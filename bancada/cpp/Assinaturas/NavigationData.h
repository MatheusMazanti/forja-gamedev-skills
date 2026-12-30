#pragma once
#include "UObject.h"
struct FNavigationPath // doc: Runtime/NavigationSystem/FNavigationPath
{
    bool IsPartial() const;
    bool IsValid() const;
    FVector GetEndLocation() const;
    FVector GetDestinationLocation() const;
};
struct FNavPathSharedPtr // doc: Runtime/Core/TSharedPtr + Runtime/AIModule/AAIController
{
    bool IsValid() const;
    FNavigationPath* operator->() const;
};
