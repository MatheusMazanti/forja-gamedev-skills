// trecho: relogio
#pragma once
#include "CoreMinimal.h"
#include "Engine/World.h"
#include "GameFramework/GameStateBase.h"

/** O relógio do servidor, parecido em todas as máquinas. É zero até o Game State chegar ao cliente. */
inline double RelogioDoServidor(const UWorld* Mundo)
{
    const AGameStateBase* Quadro = Mundo ? Mundo->GetGameState() : nullptr;
    return Quadro ? Quadro->GetServerWorldTimeSeconds() : 0.;
}
// fim: relogio
