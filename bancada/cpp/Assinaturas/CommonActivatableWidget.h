#pragma once
#include "CommonUserWidget.h"
#include "Input/UIActionBindingHandle.h"
class UCommonActivatableWidget : public UCommonUserWidget // doc: Plugins/CommonUI/UCommonActivatableWidget
{
public:
    void ActivateWidget();
    void DeactivateWidget();
    bool IsActivated() const;
    virtual TOptional<FUIInputConfig> GetDesiredInputConfig() const;
protected:
    virtual UWidget* NativeGetDesiredFocusTarget() const;
    virtual void NativeOnActivated();
    virtual void NativeOnDeactivated();
    virtual bool NativeOnHandleBackAction();
};
