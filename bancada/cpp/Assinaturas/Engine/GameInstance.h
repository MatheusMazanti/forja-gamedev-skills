#pragma once
#include "UObject.h"
class UGameInstance : public UObject // doc: Runtime/Engine/UGameInstance
{
public:
    virtual void Init();
    virtual void Shutdown();
    template <class T> T* GetSubsystem() const { return nullptr; }
};
