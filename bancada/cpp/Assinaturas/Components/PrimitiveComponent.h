#pragma once
#include "Components/SceneComponent.h"
#include "Engine/EngineTypes.h"
#include "Engine/HitResult.h"
#include "Engine/World.h"
class UPrimitiveComponent : public USceneComponent // doc: Runtime/Engine/UPrimitiveComponent
{
public:
    FForjaDelegado<UPrimitiveComponent*, AActor*, UPrimitiveComponent*, FVector, const FHitResult&> OnComponentHit;
    virtual void SetSimulatePhysics(bool bSimulate);
    virtual ECollisionEnabled::Type GetCollisionEnabled() const;
    virtual void SetCollisionEnabled(ECollisionEnabled::Type NewType);
    virtual void SetCollisionProfileName(FName InCollisionProfileName, bool bUpdateOverlaps = true);
    void IgnoreActorWhenMoving(AActor* Actor, bool bShouldIgnore);
    void ClearMoveIgnoreActors();
};
class UShapeComponent : public UPrimitiveComponent {}; // doc: Runtime/Engine/UShapeComponent
