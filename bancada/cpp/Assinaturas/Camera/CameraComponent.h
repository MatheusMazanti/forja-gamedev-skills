#pragma once
#include "Components/SceneComponent.h"
#include "Camera/CameraTypes.h"
class UCameraComponent : public USceneComponent // doc: Runtime/Engine/UCameraComponent
{
public:
    float FieldOfView = 90.f, AspectRatio = 1.777778f;
    bool bUsePawnControlRotation = false;
    virtual void SetFieldOfView(float InFieldOfView);
    virtual void GetCameraView(float DeltaTime, FMinimalViewInfo& DesiredView);
};
