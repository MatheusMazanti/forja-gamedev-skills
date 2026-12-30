#pragma once
#include "CommonInputModeTypes.h"
#include "Engine/EngineBaseTypes.h"
struct FUIInputConfig { FUIInputConfig() = default; FUIInputConfig(ECommonInputMode InInputMode, EMouseCaptureMode InMouseCaptureMode, bool bInHideCursorDuringViewportCapture = true) {} }; // doc: Plugins/CommonUI/FUIInputConfig
