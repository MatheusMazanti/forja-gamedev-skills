#pragma once
// Eventos de C++ puro. Na engine, CoreMinimal.h já os traz.
#include "UObject.h"
template <class F> class TDelegate;
template <class R, class... P> class TDelegate<R(P...)> // doc: Runtime/Core/TDelegate + guia:delegates-and-lambda-functions-in-unreal-engine
{
public:
    template <class U> void BindUObject(U* Quem, R (U::*Funcao)(P...)) {}
    bool IsBound() const { return false; }
};
template <class F> class TMulticastDelegate;
template <class... P> class TMulticastDelegate<void(P...)> // doc: Runtime/Core/TMulticastDelegate + guia:multicast-delegates-in-unreal-engine
{
public:
    template <class U> void AddUObject(U* Quem, void (U::*Funcao)(P...)) {}
    void RemoveAll(const void* Quem) {}
};
