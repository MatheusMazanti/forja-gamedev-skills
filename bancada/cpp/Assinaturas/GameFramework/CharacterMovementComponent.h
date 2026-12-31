#pragma once
#include "Components/ActorComponent.h"
#include "Templates/SharedPointer.h"
enum EMovementMode : int { MOVE_None, MOVE_Walking, MOVE_NavWalking, MOVE_Falling, MOVE_Swimming, MOVE_Flying, MOVE_Custom, MOVE_MAX };
struct FNavAgentProperties { bool bCanCrouch = false; }; // doc: Runtime/Engine/FNavAgentProperties + Runtime/Engine/FMovementProperties
class ACharacter; class UCharacterMovementComponent; class FNetworkPredictionData_Client_Character;
class FNetworkPredictionData_Client { public: virtual ~FNetworkPredictionData_Client() = default; }; // doc: Runtime/Engine/FNetworkPredictionData_Client
class FSavedMove_Character // doc: Runtime/Engine/FSavedMove_Character + Runtime/Engine/FSavedMove_Character/CompressedFlags
{
public:
    enum CompressedFlags { FLAG_JumpPressed = 0x01, FLAG_WantsToCrouch = 0x02, FLAG_Reserved_1 = 0x04, FLAG_Reserved_2 = 0x08, FLAG_Custom_0 = 0x10, FLAG_Custom_1 = 0x20, FLAG_Custom_2 = 0x40, FLAG_Custom_3 = 0x80 };
    virtual ~FSavedMove_Character() = default;
    float DeltaTime = 0.f, TimeStamp = 0.f;
    virtual void Clear();
    virtual void SetMoveFor(ACharacter* C, float InDeltaTime, FVector const& NewAccel, FNetworkPredictionData_Client_Character& ClientData);
    virtual void PrepMoveFor(ACharacter* C);
    virtual uint8 GetCompressedFlags() const;
    virtual bool CanCombineWith(const TSharedPtr<FSavedMove_Character>& NewMove, ACharacter* InCharacter, float MaxDelta) const;
    virtual void CombineWith(const FSavedMove_Character* OldMove, ACharacter* InCharacter, APlayerController* PC, const FVector& OldStartLocation);
};
using FSavedMovePtr = TSharedPtr<FSavedMove_Character>; // lido em Runtime/Engine/FNetworkPredictionData_Client_Ch-
class FNetworkPredictionData_Client_Character : public FNetworkPredictionData_Client // doc: Runtime/Engine/FNetworkPredictionData_Client_Ch-
{
public:
    explicit FNetworkPredictionData_Client_Character(const UCharacterMovementComponent& ClientMovement);
    virtual FSavedMovePtr AllocateNewMove();
};
class UMovementComponent : public UActorComponent // doc: Runtime/Engine/UMovementComponent + Runtime/Engine/UNavMovementComponent
{
public:
    UMovementComponent() = default;
    explicit UMovementComponent(const FObjectInitializer& ObjectInitializer);
    FVector Velocity;
    virtual float GetGravityZ() const;
    virtual float GetMaxSpeed() const;
    virtual bool IsFalling() const;
    virtual bool IsCrouching() const;
    virtual FNavAgentProperties& GetNavAgentPropertiesRef();
    virtual void StopMovementImmediately();
    virtual void SetUpdatedComponent(USceneComponent* NewUpdatedComponent);
};
class UCharacterMovementComponent : public UMovementComponent // doc: Runtime/Engine/UCharacterMovementComponent + guia:understanding-networked-movement-in-the-character-movement-component-for-unreal-engine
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
    virtual void DisableMovement();
    virtual bool DoJump(bool bReplayingMoves, float DeltaTime);
    virtual FVector NewFallVelocity(const FVector& InitialVelocity, const FVector& Gravity, float DeltaTime) const;
    virtual void PhysFalling(float deltaTime, int32 Iterations);
    virtual void OnMovementModeChanged(EMovementMode PreviousMovementMode, uint8 PreviousCustomMode);
    void SetWalkableFloorAngle(float InWalkableFloorAngle);
    ACharacter* GetCharacterOwner() const;
    virtual bool CanAttemptJump() const;
    FVector GetCurrentAcceleration() const;
    FVector GetLastUpdateRequestedVelocity() const;
    virtual float GetMaxAcceleration() const;
    virtual float ComputeAnalogInputModifier() const;
    virtual void CalcVelocity(float DeltaTime, float Friction, bool bFluid, float BrakingDeceleration);
    virtual void ControlledCharacterMove(const FVector& InputVector, float DeltaSeconds);
    virtual void UpdateCharacterStateBeforeMovement(float DeltaSeconds);
    virtual void UpdateFromCompressedFlags(uint8 Flags);
    virtual bool ClientUpdatePositionAfterServerUpdate();
    virtual FNetworkPredictionData_Client* GetPredictionData_Client() const;
    FNetworkPredictionData_Client_Character* ClientPredictionData = nullptr; // o nome está no guia de movimento em rede
    TEnumAsByte<EMovementMode> MovementMode;
};
