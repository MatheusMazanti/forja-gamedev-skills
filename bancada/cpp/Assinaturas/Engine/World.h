#pragma once
#include "UObject.h"
#include "Engine/EngineTypes.h"
#include "Engine/HitResult.h"
enum ECollisionChannel : int { ECC_WorldStatic, ECC_WorldDynamic, ECC_Pawn, ECC_Visibility, ECC_Camera, ECC_PhysicsBody, ECC_Vehicle, ECC_Destructible, ECC_GameTraceChannel1, ECC_GameTraceChannel2 };
struct FCollisionShape { static FCollisionShape MakeSphere(const float SphereRadius); static FCollisionShape MakeCapsule(const float CapsuleRadius, const float CapsuleHalfHeight); static FCollisionShape MakeBox(const FVector& BoxHalfExtent); }; // doc: Runtime/PhysicsCore/FCollisionShape
struct FCollisionQueryParams { FCollisionQueryParams() = default; FCollisionQueryParams(FName Etiqueta, bool bComplexo = false, const AActor* Ignorar = nullptr); void AddIgnoredActor(const AActor* InIgnoreActor); bool bTraceComplex = false; }; // doc: Runtime/Engine/FCollisionQueryParams
enum class ESpawnActorCollisionHandlingMethod : uint8 { Undefined, AlwaysSpawn, AdjustIfPossibleButAlwaysSpawn, AdjustIfPossibleButDontSpawnIfColliding, DontSpawnIfColliding };
struct FActorSpawnParameters { AActor* Owner = nullptr; APawn* Instigator = nullptr; ESpawnActorCollisionHandlingMethod SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::Undefined; }; // doc: Runtime/Engine/FActorSpawnParameters
class FConstPlayerControllerIterator { public: explicit operator bool() const { return false; } FConstPlayerControllerIterator& operator++() { return *this; } const TWeakObjectPtr<APlayerController>* operator->() const { return nullptr; } }; // o tipo que UWorld::GetPlayerControllerIterator devolve
class UWorld : public UObject // doc: Runtime/Engine/UWorld
{
public:
    float GetDeltaSeconds() const;
    double GetTimeSeconds() const;
    double GetRealTimeSeconds() const;
    float GetGravityZ() const;
    FTimerManager& GetTimerManager() const;
    APlayerController* GetFirstPlayerController() const;
    FConstPlayerControllerIterator GetPlayerControllerIterator() const;
    float DeltaRealTimeSeconds = 0.f;
    bool LineTraceSingleByChannel(FHitResult& OutHit, const FVector& Start, const FVector& End, ECollisionChannel TraceChannel, const FCollisionQueryParams& Params = FCollisionQueryParams()) const;
    bool SweepSingleByChannel(FHitResult& OutHit, const FVector& Start, const FVector& End, const FQuat& Rot, ECollisionChannel TraceChannel, const FCollisionShape& CollisionShape, const FCollisionQueryParams& Params = FCollisionQueryParams()) const;
    template <class T> T* SpawnActor(UClass* Classe, const FVector& Lugar, const FRotator& Giro, const FActorSpawnParameters& Opcoes = FActorSpawnParameters()) { return nullptr; }
    template <class T> T* SpawnActor(UClass* Classe, const FTransform& Lugar, const FActorSpawnParameters& Opcoes = FActorSpawnParameters()) { return nullptr; }
    template <class T> T* SpawnActorDeferred(UClass* Class, const FTransform& Transform, AActor* Owner = nullptr, APawn* Instigator = nullptr, ESpawnActorCollisionHandlingMethod CollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::Undefined) { return nullptr; }
    bool ServerTravel(const FString& InURL, bool bAbsolute = false, bool bShouldSkipGameNotify = false);
    template <class T> T* GetAuthGameMode() const { return nullptr; }
    AGameStateBase* GetGameState() const;
    bool IsNetMode(ENetMode Mode) const;
    bool IsPartitionedWorld() const;
    template <class T> T* GetGameState() const { return nullptr; }
    template <class T> T* GetSubsystem() const { return nullptr; }
};
