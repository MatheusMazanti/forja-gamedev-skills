#pragma once
#include "CoreMinimal.h"
class ULevel; class ULevelStreaming;
class FLevelUtils { public: static ULevelStreaming* FindStreamingLevel(const ULevel* Level); }; // doc: Runtime/Engine/FLevelUtils
