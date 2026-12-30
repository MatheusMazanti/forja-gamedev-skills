#pragma once
#include "Components/SceneComponent.h"
#include "Engine/World.h"
class USpringArmComponent : public USceneComponent // doc: Runtime/Engine/USpringArmComponent
{
public:
    static const FName SocketName;
    float TargetArmLength = 300.f, ProbeSize = 12.f, CameraLagSpeed = 10.f, CameraRotationLagSpeed = 10.f, CameraLagMaxTimeStep = 1.f / 60.f, CameraLagMaxDistance = 0.f;
    FVector SocketOffset, TargetOffset;
    TEnumAsByte<ECollisionChannel> ProbeChannel = ECC_Camera;
    bool bDoCollisionTest = true, bUsePawnControlRotation = false, bEnableCameraLag = false, bEnableCameraRotationLag = false, bUseCameraLagSubstepping = true;
    FRotator GetTargetRotation() const;
protected:
    virtual void UpdateDesiredArmLocation(bool bDoTrace, bool bDoLocationLag, bool bDoRotationLag, float DeltaTime);
    virtual FVector BlendLocations(const FVector& DesiredArmLocation, const FVector& TraceHitLocation, bool bHitSomething, float DeltaTime);
};
