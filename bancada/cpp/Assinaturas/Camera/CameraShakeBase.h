#pragma once
#include "UObject.h"
class UCameraShakeBase : public UObject { public: bool bSingleInstance = false; float ShakeScale = 1.f; }; // doc: Runtime/Engine/UCameraShakeBase
