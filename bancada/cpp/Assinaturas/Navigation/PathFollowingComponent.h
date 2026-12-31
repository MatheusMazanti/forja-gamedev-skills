#pragma once
#include "Components/ActorComponent.h"
#include "AITypes.h"
#include "NavigationData.h"
// Os três foram lidos em Runtime/AIModule/EPathFollowingStatus__Type e EPathFollowingResult__Type. O de RequestResult não tem página: os nomes são os da engine, de memória.
namespace EPathFollowingStatus { enum Type : int { Idle, Waiting, Paused, Moving }; }
namespace EPathFollowingResult { enum Type : int { Success, Blocked, OffPath, Aborted, Skipped_DEPRECATED, Invalid }; }
namespace EPathFollowingRequestResult { enum Type : int { Failed, AlreadyAtGoal, RequestSuccessful }; }
struct FPathFollowingResult // doc: Runtime/AIModule/FPathFollowingResult
{
    TEnumAsByte<EPathFollowingResult::Type> Code;
    bool IsSuccess() const;
    bool IsFailure() const;
    bool IsInterrupted() const;
};
struct FPathFollowingRequestResult // doc: Runtime/AIModule/FPathFollowingRequestResult
{
    FAIRequestID MoveId;
    TEnumAsByte<EPathFollowingRequestResult::Type> Code;
};
class UPathFollowingComponent : public UActorComponent // doc: Runtime/AIModule/UPathFollowingComponent
{
public:
    UPathFollowingComponent() = default;
    explicit UPathFollowingComponent(const FObjectInitializer& ObjectInitializer);
    const FNavPathSharedPtr GetPath() const;
    bool HasPartialPath() const;
    bool DidMoveReachGoal() const;
    EPathFollowingStatus::Type GetStatus() const;
};
