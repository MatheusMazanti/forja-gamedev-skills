#pragma once
#include "UObject.h"
class UWidget : public UObject // doc: Runtime/UMG/UWidget
{
public:
    void SetFocus();
    void SetUserFocus(APlayerController* PlayerController);
    virtual void RemoveFromParent();
};
