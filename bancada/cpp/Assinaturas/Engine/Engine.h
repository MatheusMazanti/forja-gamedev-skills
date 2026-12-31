#pragma once
#include "Delegates/Delegate.h"
#include "Engine/EngineBaseTypes.h"
class UNetDriver;
namespace ENetworkFailure { enum Type : int { NetDriverAlreadyExists, NetDriverCreateFailure, NetDriverListenFailure, ConnectionLost, ConnectionTimeout, FailureReceived, OutdatedClient, OutdatedServer, PendingConnectionFailure }; } // o tipo aparece em UEngine::BroadcastNetworkFailure
class UEngine : public UObject // doc: Runtime/Engine/UEngine
{
public:
    TMulticastDelegate<void(UWorld*, UNetDriver*, ENetworkFailure::Type, const FString&)>& OnNetworkFailure();
    TMulticastDelegate<void(UWorld*, ETravelFailure::Type, const FString&)>& OnTravelFailure();
};
extern UEngine* GEngine;
