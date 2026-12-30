#pragma once
#include "UObject.h"
namespace ETeamAttitude { enum Type : int { Friendly, Neutral, Hostile }; } // lido em Runtime/AIModule/ETeamAttitude__Type
struct FGenericTeamId // doc: Runtime/AIModule/FGenericTeamId
{
    FGenericTeamId(uint8 InTeamID = 255) : Forja_Time(InTeamID) {}
    uint8 GetId() const { return Forja_Time; }
    static FGenericTeamId GetTeamIdentifier(const AActor* TeamMember);
    static ETeamAttitude::Type GetAttitude(FGenericTeamId TeamA, FGenericTeamId TeamB);
    static const FGenericTeamId NoTeam;
private:
    uint8 Forja_Time;
};
class IGenericTeamAgentInterface // doc: Runtime/AIModule/IGenericTeamAgentInterface + Runtime/AIModule/AAIController
{
public:
    virtual ~IGenericTeamAgentInterface() = default;
    virtual void SetGenericTeamId(const FGenericTeamId& TeamID);
    virtual FGenericTeamId GetGenericTeamId() const;
};
