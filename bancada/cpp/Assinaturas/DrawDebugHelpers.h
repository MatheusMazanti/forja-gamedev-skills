#pragma once
// Só existe em build de desenvolvimento: na de lançamento, ENABLE_DRAW_DEBUG vale 0 e as chamadas somem.
#include "UObject.h"
#include "Math/Color.h"
#define ENABLE_DRAW_DEBUG 1
void DrawDebugLine(const UWorld* InWorld, FVector const& LineStart, FVector const& LineEnd, FColor const& Color, bool bPersistentLines = false, float LifeTime = -1.f, uint8 DepthPriority = 0, float Thickness = 0.f);
