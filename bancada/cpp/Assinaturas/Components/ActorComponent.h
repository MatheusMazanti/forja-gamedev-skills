#pragma once
#include "UObject.h"
class UActorComponent : public UObject // doc: Runtime/Engine/UActorComponent
{
public:
    UActorComponent() = default;
    explicit UActorComponent(const FObjectInitializer& ObjectInitializer);
    FActorComponentTickFunction PrimaryComponentTick;
    virtual void BeginPlay();
    virtual void EndPlay(const EEndPlayReason::Type EndPlayReason);
    virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction);
    virtual void InitializeComponent();
    AActor* GetOwner() const;
    ENetRole GetOwnerRole() const;
    void SetIsReplicatedByDefault(const bool bNewReplicates);
    void SetComponentTickEnabled(bool bEnabled);
    void RegisterComponent();
    void DestroyComponent(bool bPromoteChildren = false);
};
