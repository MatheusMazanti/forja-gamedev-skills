#pragma once
#include "CoreMinimal.h"
struct FWorldPartitionStreamingQuerySource // doc: Runtime/Engine/FWorldPartitionStreamingQuerySou-
{
    FWorldPartitionStreamingQuerySource(const FVector& InLocation) : Location(InLocation) {}
    FVector Location;
    float Radius = 0.f;
    bool bUseGridLoadingRange = false;
    bool bSpatialQuery = false;
};
