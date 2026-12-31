#pragma once
#include "UObject.h"
#include "Camera/CameraTypes.h"
class APlayerCameraManager;
class UCameraModifier : public UObject // doc: Runtime/Engine/UCameraModifier
{
public:
    uint8 Priority = 127;
    virtual bool ModifyCamera(float DeltaTime, FMinimalViewInfo& InOutPOV);
    virtual void DisableModifier(bool bImmediate = false);
};
