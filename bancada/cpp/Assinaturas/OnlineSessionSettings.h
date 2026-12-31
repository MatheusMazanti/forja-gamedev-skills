#pragma once
#include "UObject.h"
inline const FName NAME_GameSession{TEXT("GameSession")}; // na engine, é um nome do núcleo
namespace EOnlineComparisonOp { enum Type : int { Equals, NotEquals, GreaterThan, GreaterThanEquals, LessThan, LessThanEquals, Near, In, NotIn }; }
namespace EOnlineDataAdvertisementType { enum Type : int { DontAdvertise, ViaPingOnly, ViaOnlineService, ViaOnlineServiceAndPing }; }
class FOnlineSessionSettings // doc: Plugins/OnlineSubsystem/FOnlineSessionSettings
{
public:
    int32 NumPublicConnections = 0;
    bool bShouldAdvertise = false;
    bool bAllowJoinInProgress = false;
    bool bIsLANMatch = false;
    bool bIsDedicated = false;
    bool bUsesPresence = false;
    bool bAllowJoinViaPresence = false;
    bool bAllowInvites = false;
    bool bUseLobbiesIfAvailable = false;
    template <class ValueType> void Set(FName Key, const ValueType& Value, EOnlineDataAdvertisementType::Type InType) {}
};
class FOnlineSession // doc: Plugins/OnlineSubsystem/FOnlineSession
{
public:
    FString OwningUserName;
    FOnlineSessionSettings SessionSettings;
    int32 NumOpenPublicConnections = 0;
};
class FOnlineSessionSearchResult // doc: Plugins/OnlineSubsystem/FOnlineSessionSearchResult
{
public:
    FOnlineSession Session;
    int32 PingInMs = 0;
    bool IsValid() const;
};
class FOnlineSearchSettings { public: template <class ValueType> void Set(FName Key, const ValueType& Value, EOnlineComparisonOp::Type InType) {} }; // doc: Plugins/OnlineSubsystem/FOnlineSearchSettings
class FOnlineSessionSearch // doc: Plugins/OnlineSubsystem/FOnlineSessionSearch
{
public:
    TArray<FOnlineSessionSearchResult> SearchResults;
    FOnlineSearchSettings QuerySettings;
    bool bIsLanQuery = false;
    int32 MaxSearchResults = 1;
};
