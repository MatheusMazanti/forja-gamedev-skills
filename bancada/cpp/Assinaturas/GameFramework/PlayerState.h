#pragma once
#include "GameFramework/Actor.h"
class APlayerState : public AActor // doc: Runtime/Engine/APlayerState
{
public:
    APawn* GetPawn() const;
    template <class T> T* GetPawn() const { return nullptr; }
    APlayerController* GetPlayerController() const;
    AController* GetOwningController() const;
    FString GetPlayerName() const;
    int32 GetPlayerId() const;
    float GetPingInMilliseconds() const;
    float GetScore() const;
    void SetScore(const float NewScore);
protected:
    virtual void CopyProperties(APlayerState* PlayerState);
    virtual void OverrideWith(APlayerState* PlayerState);
};
