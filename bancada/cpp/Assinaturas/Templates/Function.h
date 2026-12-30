#pragma once
// Na engine, CoreMinimal.h já o traz.
#include <functional>
template <class F> using TFunction = std::function<F>; // Runtime/Core/TFunction
