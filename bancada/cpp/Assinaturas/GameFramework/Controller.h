#pragma once
#include "GameFramework/Actor.h"
class ACharacter;
class AController : public AActor // doc: Runtime/Engine/AController
{
public:
    APawn* GetPawn() const;
    ACharacter* GetCharacter() const;
    template <class T> T* GetPlayerState() const { return nullptr; }
    bool IsPlayerController() const;
    FRotator GetControlRotation() const;
    virtual void GetPlayerViewPoint(FVector& Location, FRotator& Rotation) const;
    void SetControlRotation(const FRotator& NewRotation);
    void Possess(APawn* InPawn);
    void UnPossess();
    virtual void OnPossess(APawn* InPawn);
    virtual void OnUnPossess();
    bool IsLocalController() const;
    bool IsLocalPlayerController() const;
};
