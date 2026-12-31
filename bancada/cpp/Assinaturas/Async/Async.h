#pragma once
// Async é uma função: conferida à mão em Runtime/Core/Async. Devolve um TFuture, que aqui ninguém usa.
#include "CoreMinimal.h"
enum class EAsyncExecution { TaskGraph, TaskGraphMainThread, TaskGraphMainTick, Thread, ThreadPool }; // doc: Runtime/Core/EAsyncExecution
template <class F> void Async(EAsyncExecution Execution, F&& Callable) {}
