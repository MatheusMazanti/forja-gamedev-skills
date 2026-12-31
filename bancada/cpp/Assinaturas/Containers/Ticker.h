#pragma once
#include "Delegates/Delegate.h"
using FTickerDelegate = TDelegate<bool(float)>;
class FTSTicker // doc: Runtime/Core/FTSTicker
{
public:
    struct FDelegateHandle {};
    static FTSTicker& GetCoreTicker();
    FDelegateHandle AddTicker(const FTickerDelegate& InDelegate, float InDelay = 0.f);
    static void RemoveTicker(FDelegateHandle Handle);
};
