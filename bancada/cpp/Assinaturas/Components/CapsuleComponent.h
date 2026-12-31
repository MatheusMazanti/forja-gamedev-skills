#pragma once
#include "Components/PrimitiveComponent.h"
class UCapsuleComponent : public UShapeComponent // doc: Runtime/Engine/UCapsuleComponent
{
public:
    void InitCapsuleSize(float InRadius, float InHalfHeight);
    float GetScaledCapsuleRadius() const;
    float GetScaledCapsuleHalfHeight() const;
};
