#pragma once
#include "UObject.h"
enum class EHardwareDevicePrimaryType : uint8 { Unspecified, KeyboardAndMouse, Gamepad, Touch, MotionTracking, RacingWheel, FlightStick, Camera, Instrument }; // doc: Runtime/Engine/EHardwareDevicePrimaryType
struct FHardwareDeviceIdentifier // doc: Runtime/Engine/FHardwareDeviceIdentifier
{
    FName InputClassName, HardwareDeviceIdentifier;
    EHardwareDevicePrimaryType PrimaryDeviceType = EHardwareDevicePrimaryType::Unspecified;
    bool IsValid() const;
};
