#pragma once
#include "UObject.h"
#include "Components/SceneComponent.h"
#include "Engine/HitResult.h"
#include "Engine/EngineTypes.h"
#include "Misc/Guid.h"
struct FDamageEvent {}; // doc: Runtime/Engine/FDamageEvent
class UDamageType; class ULevel;
struct FTakeAnyDamageSignature : FForjaDelegado<AActor*, float, const UDamageType*, AController*, AActor*> {}; // doc: Runtime/Engine/FTakeAnyDamageSignature
class AActor : public UObject // doc: Runtime/Engine/AActor + guia:multiplayer-programming-quick-start-for-unreal-engine
{
public:
    AActor() = default;
    explicit AActor(const FObjectInitializer& ObjectInitializer);
    FActorTickFunction PrimaryActorTick;
    bool bReplicates = false;
    bool bAlwaysRelevant = false;
    bool bOnlyRelevantToOwner = false;
    float NetPriority = 1.f;
    TEnumAsByte<ENetDormancy> NetDormancy;
    FTakeAnyDamageSignature OnTakeAnyDamage;
    TObjectPtr<USceneComponent> RootComponent;
    TObjectPtr<UInputComponent> InputComponent;
    float CustomTimeDilation = 1.f;
    TArray<FName> Tags;
    virtual void BeginPlay();
    virtual void EndPlay(const EEndPlayReason::Type EndPlayReason);
    virtual void Tick(float DeltaSeconds);
    virtual void PostInitializeComponents();
    virtual float TakeDamage(float DamageAmount, FDamageEvent const& DamageEvent, AController* EventInstigator, AActor* DamageCauser);
    virtual void NotifyActorBeginOverlap(AActor* OtherActor);
    virtual void FellOutOfWorld(const UDamageType& dmgType);
    FVector GetActorLocation() const;
    FRotator GetActorRotation() const;
    FTransform GetActorTransform() const;
    FVector GetActorForwardVector() const;
    FVector GetActorRightVector() const;
    FVector GetVelocity() const;
    bool SetActorLocation(const FVector& NewLocation, bool bSweep = false);
    bool SetActorRotation(FRotator NewRotation);
    bool SetActorLocationAndRotation(FVector NewLocation, FRotator NewRotation, bool bSweep = false, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType::None);
    bool TeleportTo(const FVector& DestLocation, const FRotator& DestRotation, bool bIsATest = false, bool bNoCheck = false);
    void SetActorHiddenInGame(bool bNewHidden);
    void SetActorEnableCollision(bool bNewActorEnableCollision);
    void SetActorTickEnabled(bool bEnabled);
    void SetReplicateMovement(bool bInReplicateMovement);
    void SetLifeSpan(float InLifespan);
    void SetOwner(AActor* NewOwner);
    void SetInstigator(APawn* InInstigator);
    AActor* GetOwner() const;
    ULevel* GetLevel() const;
    APawn* GetInstigator() const;
    AController* GetInstigatorController() const;
    bool HasAuthority() const;
    bool IsNetMode(ENetMode Mode) const;
    ENetRole GetLocalRole() const;
    void ForceNetUpdate();
    void FlushNetDormancy();
    void SetNetDormancy(ENetDormancy NewDormancy);
    void SetNetUpdateFrequency(float Frequency);
    void SetNetCullDistanceSquared(float DistanceSq);
    void SetReplicates(bool bInReplicates);
    ENetRole GetRemoteRole() const;
    ENetMode GetNetMode() const;
    bool Destroy(bool bNetForce = false, bool bShouldModifyLevel = true);
    bool ActorHasTag(FName Tag) const;
    const FGuid& GetActorGuid() const;         // os dois só existem no editor
    const FGuid& GetActorInstanceGuid() const;
    void FinishSpawning(const FTransform& Transform, bool bIsDefaultTransform = false);
    bool SetActorTransform(const FTransform& NewTransform, bool bSweep = false, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType::None);
    bool bNetStartup = false;
    double GetDistanceTo(const AActor* OtherActor) const;
    FTimerManager& GetWorldTimerManager() const;
    template <class T> T* FindComponentByClass() const { return nullptr; }
    template <class T> T* GetGameInstance() const { return nullptr; }
    UGameInstance* GetGameInstance() const;
};
