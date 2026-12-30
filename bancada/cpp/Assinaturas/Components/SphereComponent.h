#pragma once
#include "Components/PrimitiveComponent.h"
class USphereComponent : public UShapeComponent // doc: Runtime/Engine/USphereComponent
{
public:
    void InitSphereRadius(float InSphereRadius);
};
