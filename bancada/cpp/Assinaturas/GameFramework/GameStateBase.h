#pragma once
#include "GameFramework/Actor.h"
class APlayerState;
class AGameStateBase : public AActor // doc: Runtime/Engine/AGameStateBase
{
public:
    TArray<TObjectPtr<APlayerState>> PlayerArray;
    TObjectPtr<AGameModeBase> AuthorityGameMode;
    virtual double GetServerWorldTimeSeconds() const;
    virtual bool HasBegunPlay() const;
};
