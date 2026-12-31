#pragma once
#include "GameFramework/Controller.h"
#include "GenericTeamAgentInterface.h"
#include "Navigation/PathFollowingComponent.h"
class UBehaviorTree; class UBlackboardComponent; class UBrainComponent; class UAIPerceptionComponent; class UNavigationQueryFilter;
class AAIController : public AController, public IGenericTeamAgentInterface // doc: Runtime/AIModule/AAIController
{
public:
    explicit AAIController(const FObjectInitializer& ObjectInitializer = FObjectInitializer::Get());
    TObjectPtr<UBrainComponent> BrainComponent;
    virtual FPathFollowingRequestResult MoveTo(const FAIMoveRequest& MoveRequest, FNavPathSharedPtr* OutPath = nullptr);
    EPathFollowingRequestResult::Type MoveToLocation(const FVector& Dest, float AcceptanceRadius = -1.f, bool bStopOnOverlap = true, bool bUsePathfinding = true, bool bProjectDestinationToNavigation = false, bool bCanStrafe = true, TSubclassOf<UNavigationQueryFilter> FilterClass = {}, bool bAllowPartialPath = true);
    EPathFollowingRequestResult::Type MoveToActor(AActor* Goal, float AcceptanceRadius = -1.f, bool bStopOnOverlap = true, bool bUsePathfinding = true, bool bCanStrafe = true, TSubclassOf<UNavigationQueryFilter> FilterClass = {}, bool bAllowPartialPath = true);
    virtual void StopMovement();
    virtual void OnMoveCompleted(FAIRequestID RequestID, const FPathFollowingResult& Result);
    EPathFollowingStatus::Type GetMoveStatus() const;
    bool HasPartialPath() const;
    UPathFollowingComponent* GetPathFollowingComponent() const;
    virtual bool LineOfSightTo(const AActor* Other, FVector ViewPoint = FVector::ZeroVector, bool bAlternateChecks = false) const;
    virtual bool RunBehaviorTree(UBehaviorTree* BTAsset);
    UBlackboardComponent* GetBlackboardComponent();
    const UBlackboardComponent* GetBlackboardComponent() const;
    UAIPerceptionComponent* GetAIPerceptionComponent();
    void SetPerceptionComponent(UAIPerceptionComponent& InPerceptionComponent);
    virtual void SetGenericTeamId(const FGenericTeamId& TeamID) override;
    virtual FGenericTeamId GetGenericTeamId() const override;
};
