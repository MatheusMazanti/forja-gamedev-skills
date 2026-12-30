#pragma once
#include "CoreMinimal.h"
enum ETravelType : int { TRAVEL_Absolute, TRAVEL_Partial, TRAVEL_Relative, TRAVEL_MAX }; // doc: Runtime/Engine/ETravelType
enum class EMouseCaptureMode : uint8 { NoCapture, CapturePermanently, CapturePermanently_IncludingInitialMouseDown, CaptureDuringMouseDown, CaptureDuringRightMouseDown }; // doc: Runtime/Engine/EMouseCaptureMode
