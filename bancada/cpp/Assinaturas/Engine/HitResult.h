#pragma once
#include "UObject.h"
struct FHitResult // doc: Runtime/Engine/FHitResult
{
    FHitResult() = default;
    FHitResult(AActor* InActor, UPrimitiveComponent* InComponent, FVector const& HitLoc, FVector const& HitNorm);
    FVector Location, ImpactPoint, Normal, ImpactNormal, TraceStart, TraceEnd;
    float Distance = 0.f, Time = 1.f;
    bool bBlockingHit = false, bStartPenetrating = false;
    AActor* GetActor() const;
    UPrimitiveComponent* GetComponent() const;
};
