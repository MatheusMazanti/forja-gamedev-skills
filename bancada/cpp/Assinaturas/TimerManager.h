#pragma once
#include "UObject.h"
struct FTimerHandle { bool IsValid() const { return false; } void Invalidate() {} }; // doc: Runtime/Engine/FTimerHandle
class FTimerManager // doc: Runtime/Engine/FTimerManager
{
public:
    template <class U> void SetTimer(FTimerHandle& InOutHandle, U* InObj, void (U::*InTimerMethod)(), float InRate, bool InbLoop = false, float InFirstDelay = -1.f) {}
    void ClearTimer(FTimerHandle& InHandle);
    void ClearAllTimersForObject(void const* Object);
    bool IsTimerActive(FTimerHandle InHandle) const;
    float GetTimerRemaining(FTimerHandle InHandle) const;
};
