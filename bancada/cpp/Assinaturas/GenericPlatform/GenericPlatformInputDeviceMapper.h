#pragma once
#include "Delegates/Delegate.h"
#include "Misc/CoreMiscDefines.h"
enum class EInputDeviceConnectionState : uint8 { Invalid, Unknown, Disconnected, Connected }; // doc: Runtime/Core/EInputDeviceConnectionState
class IPlatformInputDeviceMapper // doc: Runtime/ApplicationCore/IPlatformInputDeviceMapper
{
public:
    static IPlatformInputDeviceMapper& Get();
    TMulticastDelegate<void(EInputDeviceConnectionState, FPlatformUserId, FInputDeviceId)>& GetOnInputDeviceConnectionChange() const;
};
