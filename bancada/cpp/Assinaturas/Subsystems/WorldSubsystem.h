#pragma once
#include "Subsystems/Subsystem.h"
#include "Stats/Stats.h"
class UWorldSubsystem : public USubsystem // doc: Runtime/Engine/UWorldSubsystem
{
public:
    virtual void OnWorldBeginPlay(UWorld& InWorld);
};
class UTickableWorldSubsystem : public UWorldSubsystem // doc: Runtime/Engine/UTickableWorldSubsystem
{
public:
    virtual void Tick(float DeltaTime);
    virtual TStatId GetStatId() const;
};
