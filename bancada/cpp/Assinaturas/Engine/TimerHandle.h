#pragma once
#include "UObject.h"
struct FTimerHandle { bool IsValid() const { return false; } void Invalidate() {} }; // doc: Runtime/Engine/FTimerHandle
