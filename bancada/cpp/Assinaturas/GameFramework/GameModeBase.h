#pragma once
#include "GameFramework/Actor.h"
class APlayerState;
class AGameModeBase : public AActor // doc: Runtime/Engine/AGameModeBase
{
public:
    TSubclassOf<APawn> DefaultPawnClass;
    TSubclassOf<APlayerController> PlayerControllerClass;
    TSubclassOf<AGameStateBase> GameStateClass;
    TSubclassOf<APlayerState> PlayerStateClass;
    bool bUseSeamlessTravel = false;
    TObjectPtr<AGameStateBase> GameState;
    template <class T> T* GetGameState() const { return nullptr; }
    virtual void StartPlay();
    virtual void PostLogin(APlayerController* NewPlayer);
    virtual void Logout(AController* Exiting);
    virtual void RestartPlayer(AController* NewPlayer);
    virtual int32 GetNumPlayers();
protected:
    virtual bool ShouldSpawnAtStartSpot(AController* Player);
};
