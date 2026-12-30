#pragma once
#include "GameFramework/Controller.h"
class ULocalPlayer;
class APlayerController : public AController // doc: Runtime/Engine/APlayerController
{
public:
    ULocalPlayer* GetLocalPlayer() const;
    bool IsPaused() const;
    virtual bool SetPause(bool bPause);
};
