#pragma once
#include "UObject.h"
class FSubsystemCollectionBase { public: template <class T> T* InitializeDependency() { return nullptr; } }; // doc: Runtime/Engine/FSubsystemCollectionBase
class USubsystem : public UObject // doc: Runtime/Engine/USubsystem + Runtime/Engine/UWorldSubsystem + guia:programming-subsystems-in-unreal-engine
{
public:
    virtual bool ShouldCreateSubsystem(UObject* Outer) const;
    virtual void Initialize(FSubsystemCollectionBase& Collection);
    virtual void Deinitialize();
};
