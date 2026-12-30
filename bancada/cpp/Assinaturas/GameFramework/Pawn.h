#pragma once
#include "GameFramework/Actor.h"
#include "Engine/EngineTypes.h"
class APlayerState; class UPawnMovementComponent;
class APawn : public AActor // doc: Runtime/Engine/APawn
{
public:
    APawn() = default;
    explicit APawn(const FObjectInitializer& ObjectInitializer);
    float BaseEyeHeight = 64.f;
    bool bUseControllerRotationYaw = true, bUseControllerRotationPitch = false, bUseControllerRotationRoll = false;
    TSubclassOf<AController> AIControllerClass;
    EAutoPossessAI AutoPossessAI = EAutoPossessAI::PlacedInWorld;
    virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent);
    virtual void PossessedBy(AController* NewController);
    virtual void UnPossessed();
    virtual void OnRep_Controller();
    virtual void NotifyControllerChanged();
    void AddMovementInput(FVector WorldDirection, float ScaleValue = 1.f, bool bForce = false);
    void AddControllerYawInput(float Val);
    void AddControllerPitchInput(float Val);
    FRotator GetControlRotation() const;
    AController* GetController() const;
    template <class T> T* GetController() const { return nullptr; }
    APlayerState* GetPlayerState() const;
    bool IsLocallyControlled() const;
    bool IsPlayerControlled() const;
    FVector GetPawnViewLocation() const;
    virtual FVector GetNavAgentLocation() const;
    virtual UPawnMovementComponent* GetMovementComponent() const;
};
