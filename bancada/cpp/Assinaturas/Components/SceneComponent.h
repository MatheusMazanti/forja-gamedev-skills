#pragma once
#include "Components/ActorComponent.h"
class USceneComponent : public UActorComponent // doc: Runtime/Engine/USceneComponent
{
public:
    void SetupAttachment(USceneComponent* InParent, FName InSocketName = NAME_None);
    FVector GetComponentLocation() const;
    FRotator GetComponentRotation() const;
    FVector GetForwardVector() const;
    FVector GetRightVector() const;
    FVector GetUpVector() const;
    void SetRelativeLocation(FVector NewLocation);
    void SetRelativeRotation(FRotator NewRotation);
    void SetRelativeScale3D(FVector NewScale3D);
    FVector GetRelativeScale3D() const;
    void SetWorldLocation(FVector NewLocation);
    void SetWorldRotation(FRotator NewRotation);
};
