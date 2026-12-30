#pragma once
#include "UObject.h"
struct FTimerHandle { bool IsValid() const { return false; } void Invalidate() {} }; // doc: Runtime/Engine/FTimerHandle
// O tipo real é um TDelegate<void()>. Os valores dados ao criar voltam para a função quando o tempo acaba.
class FTimerDelegate // doc: guia:gameplay-timers-in-unreal-engine + guia:overview-of-online-services-in-unreal-engine
{
public:
    template <class U, class... P, class... V> static FTimerDelegate CreateUObject(U* InUserObject, void (U::*InFunc)(P...), V... Vars) { static_assert(std::is_invocable_v<decltype(InFunc), U*, V...>); return FTimerDelegate(); }
};
class FTimerManager // doc: Runtime/Engine/FTimerManager
{
public:
    template <class U> void SetTimer(FTimerHandle& InOutHandle, U* InObj, void (U::*InTimerMethod)(), float InRate, bool InbLoop = false, float InFirstDelay = -1.f) {}
    void SetTimer(FTimerHandle& InOutHandle, const FTimerDelegate& InDelegate, float InRate, bool InbLoop = false, float InFirstDelay = -1.f);
    void ClearTimer(FTimerHandle& InHandle);
    void ClearAllTimersForObject(void const* Object);
    bool IsTimerActive(FTimerHandle InHandle) const;
    float GetTimerRemaining(FTimerHandle InHandle) const;
};
