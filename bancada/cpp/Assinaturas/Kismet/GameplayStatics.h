#pragma once
#include "UObject.h"
#include "Delegates/Delegate.h"
class UDamageType; class USaveGame; struct FHitResult;
using FAsyncSaveGameToSlotDelegate = TDelegate<void(const FString&, const int32, bool)>;        // guia saving-and-loading-your-game-in-unreal-engine
using FAsyncLoadGameFromSlotDelegate = TDelegate<void(const FString&, const int32, USaveGame*)>;
class UGameplayStatics : public UObject // doc: Runtime/Engine/UGameplayStatics
{
public:
    static float ApplyDamage(AActor* DamagedActor, float BaseDamage, AController* EventInstigator, AActor* DamageCauser, TSubclassOf<UDamageType> DamageTypeClass);
    static float ApplyPointDamage(AActor* DamagedActor, float BaseDamage, const FVector& HitFromDirection, const FHitResult& HitInfo, AController* EventInstigator, AActor* DamageCauser, TSubclassOf<UDamageType> DamageTypeClass);
    static APawn* GetPlayerPawn(const UObject* WorldContextObject, int32 PlayerIndex);
    static APlayerController* GetPlayerController(const UObject* WorldContextObject, int32 PlayerIndex);
    static APlayerController* CreatePlayer(const UObject* WorldContextObject, int32 ControllerId = -1, bool bSpawnPlayerController = true);
    static void RemovePlayer(APlayerController* Player, bool bDestroyPawn);
    static void SetForceDisableSplitscreen(const UObject* WorldContextObject, bool bDisable);
    static void SetGlobalTimeDilation(const UObject* WorldContextObject, float TimeDilation);
    static bool SetGamePaused(const UObject* WorldContextObject, bool bPaused);
    static USaveGame* CreateSaveGameObject(TSubclassOf<USaveGame> SaveGameClass);
    static bool SaveGameToMemory(USaveGame* SaveGameObject, TArray<uint8>& OutSaveData);
    static USaveGame* LoadGameFromMemory(const TArray<uint8>& InSaveData);
    static bool SaveDataToSlot(const TArray<uint8>& InSaveData, const FString& SlotName, const int32 UserIndex);
    static bool LoadDataFromSlot(TArray<uint8>& OutSaveData, const FString& SlotName, const int32 UserIndex);
    static bool SaveGameToSlot(USaveGame* SaveGameObject, const FString& SlotName, const int32 UserIndex);
    static USaveGame* LoadGameFromSlot(const FString& SlotName, const int32 UserIndex);
    static void AsyncSaveGameToSlot(USaveGame* SaveGameObject, const FString& SlotName, const int32 UserIndex, FAsyncSaveGameToSlotDelegate SavedDelegate = FAsyncSaveGameToSlotDelegate());
    static void AsyncLoadGameFromSlot(const FString& SlotName, const int32 UserIndex, FAsyncLoadGameFromSlotDelegate LoadedDelegate);
    static bool DoesSaveGameExist(const FString& SlotName, const int32 UserIndex);
    static bool DeleteGameInSlot(const FString& SlotName, const int32 UserIndex);
    static void OpenLevel(const UObject* WorldContextObject, FName LevelName, bool bAbsolute = true, FString Options = FString());
    static FString GetCurrentLevelName(const UObject* WorldContextObject, bool bRemovePrefixString = true);
};
