#pragma once
#include "GameFramework/Actor.h"
class ACharacter;
class AController : public AActor // doc: Runtime/Engine/AController
{
public:
    APawn* GetPawn() const;
    ACharacter* GetCharacter() const;
    FRotator GetControlRotation() const;
    void SetControlRotation(const FRotator& NewRotation);
    void Possess(APawn* InPawn);
    void UnPossess();
    virtual void OnPossess(APawn* InPawn);
    virtual void OnUnPossess();
    bool IsLocalController() const;
    bool IsLocalPlayerController() const;
};
