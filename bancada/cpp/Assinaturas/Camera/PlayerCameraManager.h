#pragma once
#include "GameFramework/Actor.h"
#include "Camera/CameraModifier.h"
class APlayerCameraManager : public AActor // doc: Runtime/Engine/APlayerCameraManager
{
public:
    float ViewPitchMin = -89.9f, ViewPitchMax = 89.9f;
    virtual UCameraModifier* AddNewCameraModifier(TSubclassOf<UCameraModifier> ModifierClass);
    virtual UCameraModifier* FindCameraModifierByClass(TSubclassOf<UCameraModifier> ModifierClass);
    virtual FVector GetCameraLocation() const;
    virtual void SetGameCameraCutThisFrame();
};
