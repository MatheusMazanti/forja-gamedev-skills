#pragma once
#include "GameFramework/Actor.h"
class AGameModeBase : public AActor // doc: Runtime/Engine/AGameModeBase
{
public:
    TSubclassOf<APawn> DefaultPawnClass;
    TSubclassOf<APlayerController> PlayerControllerClass;
};
