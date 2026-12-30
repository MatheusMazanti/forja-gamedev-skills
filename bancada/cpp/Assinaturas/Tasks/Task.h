#pragma once
// Conferido à mão em Runtime/Core/TTask, Runtime/Core/FTaskHandle e Runtime/Core/UE__Tasks__Launch.
#include "CoreMinimal.h"
#define UE_SOURCE_LOCATION TEXT("aqui")
namespace UE::Tasks
{
    template <class R> class TTask // doc: Runtime/Core/TTask
    {
    public:
        bool IsValid() const;
        bool IsCompleted() const;
        bool Wait() const;
        R& GetResult();
    };
    template <class F> auto Launch(const TCHAR* DebugName, F&& TaskBody) { return TTask<decltype(TaskBody())>(); }
}
