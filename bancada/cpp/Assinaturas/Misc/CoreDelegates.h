#pragma once
#include "Delegates/Delegate.h"
class FCoreDelegates { public: static TMulticastDelegate<void()> ApplicationWillEnterBackgroundDelegate; }; // doc: Runtime/Core/FCoreDelegates
