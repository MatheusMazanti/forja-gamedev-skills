#pragma once
#include "UObject.h"
struct FHitResult // doc: Runtime/Engine/FHitResult
{
    FVector Location, ImpactPoint, Normal, ImpactNormal, TraceStart, TraceEnd;
    float Distance = 0.f, Time = 1.f;
    bool bBlockingHit = false, bStartPenetrating = false;
    AActor* GetActor() const;
    UPrimitiveComponent* GetComponent() const;
};
