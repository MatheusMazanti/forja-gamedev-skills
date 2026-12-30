#pragma once
#include "CoreMinimal.h"
struct TStatId {}; // doc: Runtime/Core/TStatId
#define RETURN_QUICK_DECLARE_CYCLE_STAT(Nome, Grupo) return TStatId()
