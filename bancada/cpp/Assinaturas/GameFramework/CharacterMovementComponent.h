#pragma once
#include "Components/ActorComponent.h"
enum EMovementMode : int { MOVE_None, MOVE_Walking, MOVE_NavWalking, MOVE_Falling, MOVE_Swimming, MOVE_Flying, MOVE_Custom, MOVE_MAX };
class ACharacter;
class UMovementComponent : public UActorComponent // doc: Runtime/Engine/UMovementComponent + Runtime/Engine/UNavMovementComponent
{
public:
    UMovementComponent() = default;
    explicit UMovementComponent(const FObjectInitializer& ObjectInitializer);
    FVector Velocity;
    virtual float GetGravityZ() const;
    virtual float GetMaxSpeed() const;
    virtual bool IsFalling() const;
    virtual void StopMovementImmediately();
};
class UCharacterMovementComponent : public UMovementComponent // doc: Runtime/Engine/UCharacterMovementComponent
{
public:
    UCharacterMovementComponent() = default;
    explicit UCharacterMovementComponent(const FObjectInitializer& ObjectInitializer);
    float GravityScale = 1.f, JumpZVelocity = 420.f, MaxWalkSpeed = 600.f, MaxWalkSpeedCrouched = 300.f, MaxAcceleration = 2048.f, BrakingDecelerationWalking = 2048.f, BrakingDecelerationFalling = 0.f, GroundFriction = 8.f, BrakingFrictionFactor = 2.f, AirControl = 0.05f, FallingLateralFriction = 0.f, MaxStepHeight = 45.f, Mass = 100.f;
    bool bOrientRotationToMovement = false, bUseControllerDesiredRotation = false, bNotifyApex = false, bUseSeparateBrakingFriction = false;
    float BrakingFriction = 0.f;
    FRotator RotationRate;
    virtual void SetMovementMode(EMovementMode NewMovementMode, uint8 NewCustomMode = 0);
    virtual bool IsMovingOnGround() const;
    virtual bool DoJump(bool bReplayingMoves, float DeltaTime);
    virtual FVector NewFallVelocity(const FVector& InitialVelocity, const FVector& Gravity, float DeltaTime) const;
    virtual void PhysFalling(float deltaTime, int32 Iterations);
    virtual void OnMovementModeChanged(EMovementMode PreviousMovementMode, uint8 PreviousCustomMode);
    void SetWalkableFloorAngle(float InWalkableFloorAngle);
    ACharacter* GetCharacterOwner() const;
    TEnumAsByte<EMovementMode> MovementMode;
};
