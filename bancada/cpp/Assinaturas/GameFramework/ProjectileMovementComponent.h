#pragma once
#include "GameFramework/MovementComponent.h"
class UProjectileMovementComponent : public UMovementComponent // doc: Runtime/Engine/UProjectileMovementComponent
{
public:
    float InitialSpeed = 0.f, MaxSpeed = 0.f, ProjectileGravityScale = 1.f, Bounciness = 0.6f, HomingAccelerationMagnitude = 0.f;
    bool bRotationFollowsVelocity = false, bShouldBounce = false, bIsHomingProjectile = false;
    TWeakObjectPtr<USceneComponent> HomingTargetComponent;
};
