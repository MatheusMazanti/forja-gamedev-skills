#pragma once
#include "Delegates/Delegate.h"
#include "OnlineSessionSettings.h"
#include "OnlineSubsystem.h"
class FUniqueNetId; class FNamedOnlineSession;
using FUniqueNetIdPtr = TSharedPtr<const FUniqueNetId>;
namespace EOnJoinSessionCompleteResult { enum Type : int { Success, SessionIsFull, SessionDoesNotExist, CouldNotRetrieveAddress, AlreadyInSession, UnknownError }; }
const TCHAR* LexToString(const EOnJoinSessionCompleteResult::Type Value);
class IOnlineSession // doc: Plugins/OnlineSubsystem/IOnlineSession
{
public:
    virtual ~IOnlineSession() = default;
    TMulticastDelegate<void(FName, bool)> OnCreateSessionCompleteDelegates;
    TMulticastDelegate<void(FName, bool)> OnDestroySessionCompleteDelegates;
    TMulticastDelegate<void(bool)> OnFindSessionsCompleteDelegates;
    TMulticastDelegate<void(FName, EOnJoinSessionCompleteResult::Type)> OnJoinSessionCompleteDelegates;
    TMulticastDelegate<void(const bool, const int32, FUniqueNetIdPtr, const FOnlineSessionSearchResult&)> OnSessionUserInviteAcceptedDelegates;
    virtual FNamedOnlineSession* GetNamedSession(FName SessionName) = 0;
    virtual bool CreateSession(int32 HostingPlayerNum, FName SessionName, const FOnlineSessionSettings& NewSessionSettings) = 0;
    virtual bool DestroySession(FName SessionName) = 0;
    virtual bool FindSessions(int32 SearchingPlayerNum, const TSharedRef<FOnlineSessionSearch>& SearchSettings) = 0;
    virtual bool JoinSession(int32 LocalUserNum, FName SessionName, const FOnlineSessionSearchResult& DesiredSession) = 0;
    virtual bool GetResolvedConnectString(FName SessionName, FString& ConnectInfo) = 0;
};
