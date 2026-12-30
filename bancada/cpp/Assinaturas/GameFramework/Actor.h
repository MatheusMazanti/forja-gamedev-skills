#pragma once
#include "UObject.h"
#include "Components/SceneComponent.h"
#include "Engine/HitResult.h"
struct FDamageEvent {}; // doc: Runtime/Engine/FDamageEvent
class AActor : public UObject // doc: Runtime/Engine/AActor + guia:multiplayer-programming-quick-start-for-unreal-engine
{
public:
    AActor() = default;
    explicit AActor(const FObjectInitializer& ObjectInitializer);
    FActorTickFunction PrimaryActorTick;
    bool bReplicates = false;
    TObjectPtr<USceneComponent> RootComponent;
    TArray<FName> Tags;
    virtual void BeginPlay();
    virtual void EndPlay(const EEndPlayReason::Type EndPlayReason);
    virtual void Tick(float DeltaSeconds);
    virtual void PostInitializeComponents();
    virtual float TakeDamage(float DamageAmount, FDamageEvent const& DamageEvent, AController* EventInstigator, AActor* DamageCauser);
    virtual void NotifyActorBeginOverlap(AActor* OtherActor);
    FVector GetActorLocation() const;
    FRotator GetActorRotation() const;
    FTransform GetActorTransform() const;
    FVector GetActorForwardVector() const;
    FVector GetActorRightVector() const;
    FVector GetVelocity() const;
    bool SetActorLocation(const FVector& NewLocation, bool bSweep = false);
    bool SetActorRotation(FRotator NewRotation);
    bool TeleportTo(const FVector& DestLocation, const FRotator& DestRotation, bool bIsATest = false, bool bNoCheck = false);
    void SetActorHiddenInGame(bool bNewHidden);
    void SetActorEnableCollision(bool bNewActorEnableCollision);
    void SetActorTickEnabled(bool bEnabled);
    void SetReplicateMovement(bool bInReplicateMovement);
    void SetLifeSpan(float InLifespan);
    void SetOwner(AActor* NewOwner);
    AActor* GetOwner() const;
    APawn* GetInstigator() const;
    AController* GetInstigatorController() const;
    bool HasAuthority() const;
    ENetRole GetLocalRole() const;
    void ForceNetUpdate();
    bool Destroy(bool bNetForce = false, bool bShouldModifyLevel = true);
    bool ActorHasTag(FName Tag) const;
    double GetDistanceTo(const AActor* OtherActor) const;
    FTimerManager& GetWorldTimerManager() const;
    template <class T> T* FindComponentByClass() const { return nullptr; }
    template <class T> T* GetGameInstance() const { return nullptr; }
};
