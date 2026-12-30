#pragma once
#include "Delegates/Delegate.h"
class FSlateApplication // doc: Runtime/Slate/FSlateApplication
{
public:
    static bool IsInitialized();
    static FSlateApplication& Get();
    TMulticastDelegate<void(const bool)>& OnApplicationActivationStateChanged();
};
