#pragma once
#include "Components/Widget.h"
class UUserWidget : public UWidget // doc: Runtime/UMG/UUserWidget
{
public:
    bool AddToPlayerScreen(int32 ZOrder = 0);
    void AddToViewport(int32 ZOrder = 0);
    void SetIsFocusable(bool InIsFocusable);
    APlayerController* GetOwningPlayer() const;
protected:
    virtual void NativeConstruct();
    virtual void NativeDestruct();
};
template <class T, class D> T* CreateWidget(D* OwningObject, TSubclassOf<UUserWidget> UserWidgetClass = nullptr) { return nullptr; } // lido em Runtime/UMG
