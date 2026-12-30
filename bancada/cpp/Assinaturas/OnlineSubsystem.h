#pragma once
#include "UObject.h"
#include "Templates/SharedPointer.h"
class IOnlineSession;
using IOnlineSessionPtr = TSharedPtr<IOnlineSession>;
class IOnlineSubsystem // doc: Plugins/OnlineSubsystem/IOnlineSubsystem
{
public:
    static IOnlineSubsystem* Get(const FName& SubsystemName = NAME_None);
    virtual ~IOnlineSubsystem() = default;
    virtual IOnlineSessionPtr GetSessionInterface() const = 0;
    virtual FName GetSubsystemName() const = 0;
};
