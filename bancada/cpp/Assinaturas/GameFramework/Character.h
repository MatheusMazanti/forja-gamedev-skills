#pragma once
#include "GameFramework/Pawn.h"
class UCharacterMovementComponent; class UCapsuleComponent; class USkeletalMeshComponent; class UAnimMontage;
class ACharacter : public APawn // doc: Runtime/Engine/ACharacter
{
public:
    ACharacter() = default;
    explicit ACharacter(const FObjectInitializer& ObjectInitializer);
    static FName CharacterMovementComponentName;
    float JumpMaxHoldTime = 0.f, JumpForceTimeRemaining = 0.f, JumpKeyHoldTime = 0.f;
    int32 JumpMaxCount = 1, JumpCurrentCount = 0;
    bool bPressedJump = false;
    bool bClientUpdating = false;
    virtual void Jump();
    virtual void StopJumping();
    bool CanJump() const;
    virtual bool CanJumpInternal_Implementation() const;
    void OnJumped();
    virtual void OnJumped_Implementation();
    virtual void Landed(const FHitResult& Hit);
    virtual void LaunchCharacter(FVector LaunchVelocity, bool bXYOverride, bool bZOverride);
    virtual void Crouch(bool bClientSimulation = false);
    virtual void UnCrouch(bool bClientSimulation = false);
    virtual float PlayAnimMontage(UAnimMontage* AnimMontage, float InPlayRate = 1.f, FName StartSectionName = NAME_None);
    virtual void StopAnimMontage(UAnimMontage* AnimMontage = nullptr);
    UCharacterMovementComponent* GetCharacterMovement() const;
    template <class T> T* GetCharacterMovement() const { return nullptr; }
    UCapsuleComponent* GetCapsuleComponent() const;
    USkeletalMeshComponent* GetMesh() const;
};
