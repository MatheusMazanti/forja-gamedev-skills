#pragma once
#include "UObject.h"
class FObjectPreSaveContext { public: bool IsCooking() const { return false; } }; // doc: Runtime/CoreUObject/FObjectPreSaveContext
