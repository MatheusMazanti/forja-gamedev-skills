#pragma once
#include "UObject.h"
#include "EnhancedActionKeyMapping.h"
#include "GameFramework/SaveGame.h"
#include "GameplayTagContainer.h"
enum class EPlayerMappableKeySlot : uint8 { First = 0, Second, Third, Fourth, Fifth, Sixth, Seventh, Unspecified, Max }; // doc: Plugins/EnhancedInput/EPlayerMappableKeySlot
struct FMapPlayerKeyArgs // doc: Plugins/EnhancedInput/FMapPlayerKeyArgs
{
    FName MappingName;
    EPlayerMappableKeySlot Slot = EPlayerMappableKeySlot::Unspecified;
    FKey NewKey;
    FName HardwareDeviceId;
    FString ProfileIdString;
    uint8 bCreateMatchingSlotIfNeeded = 1;
};
struct FPlayerKeyMapping // doc: Plugins/EnhancedInput/FPlayerKeyMapping
{
    const FKey& GetCurrentKey() const;
    const FKey& GetDefaultKey() const;
    FName GetMappingName() const;
    const FText& GetDisplayName() const;
    EPlayerMappableKeySlot GetSlot() const;
    bool IsCustomized() const;
};
struct FKeyMappingRow // doc: Plugins/EnhancedInput/FKeyMappingRow
{
    TSet<FPlayerKeyMapping> Mappings;
    bool HasAnyMappings() const;
};
class UEnhancedPlayerMappableKeyProfile : public UObject // doc: Plugins/EnhancedInput/UEnhancedPlayerMappableKeyProfil-
{
public:
    const TMap<FName, FKeyMappingRow>& GetPlayerMappingRows() const;
    virtual FPlayerKeyMapping* FindKeyMapping(const FMapPlayerKeyArgs& InArgs) const;
    virtual void ResetToDefault();
};
class UEnhancedInputUserSettings : public USaveGame // doc: Plugins/EnhancedInput/UEnhancedInputUserSettings
{
public:
    UEnhancedPlayerMappableKeyProfile* GetActiveKeyProfile() const;
    virtual bool RegisterInputMappingContext(const UInputMappingContext* IMC);
    virtual void MapPlayerKey(const FMapPlayerKeyArgs& InArgs, FGameplayTagContainer& FailureReason);
    virtual void UnMapPlayerKey(const FMapPlayerKeyArgs& InArgs, FGameplayTagContainer& FailureReason);
    virtual void ApplySettings();
    virtual void AsyncSaveSettings();
    virtual void SaveSettings();
};
