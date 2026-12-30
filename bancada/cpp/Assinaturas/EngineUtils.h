#pragma once
#include "Engine/World.h"
template <class ActorType> class TActorIterator // doc: Runtime/Engine/TActorIterator
{
public:
    explicit TActorIterator(const UWorld* InWorld) {}
    ActorType* operator*() const { return nullptr; }
    ActorType* operator->() const { return nullptr; }
    explicit operator bool() const { return false; }
    void operator++() {}
};
