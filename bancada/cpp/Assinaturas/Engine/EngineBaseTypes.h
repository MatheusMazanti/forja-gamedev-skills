#pragma once
#include "CoreMinimal.h"
enum ETravelType : int { TRAVEL_Absolute, TRAVEL_Partial, TRAVEL_Relative, TRAVEL_MAX }; // doc: Runtime/Engine/ETravelType
enum class EMouseCaptureMode : uint8 { NoCapture, CapturePermanently, CapturePermanently_IncludingInitialMouseDown, CaptureDuringMouseDown, CaptureDuringRightMouseDown }; // doc: Runtime/Engine/EMouseCaptureMode
namespace ETravelFailure { enum Type : int { NoLevel, LoadMapFailure, InvalidURL, PackageMissing, PackageVersion, NoDownload, TravelFailure, CheatCommands, PendingNetGameCreateFailure, CloudSaveFailure, ServerTravelFailure, ClientTravelFailure }; } // lido em Runtime/Engine/ETravelFailure__Type
