#pragma once
#include "CoreMinimal.h"
struct FPlatformUserId { bool IsValid() const; int32 GetInternalId() const; bool operator==(const FPlatformUserId&) const { return true; } bool operator!=(const FPlatformUserId&) const { return false; } }; // doc: Runtime/Core/FPlatformUserId
struct FInputDeviceId { bool IsValid() const; int32 GetId() const; bool operator==(const FInputDeviceId&) const { return true; } bool operator!=(const FInputDeviceId&) const { return false; } }; // doc: Runtime/Core/FInputDeviceId
