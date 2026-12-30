// trecho: time
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "GenericTeamAgentInterface.h"
#include "PersonagemComTime.generated.h"

/** Jogador e inimigos descendem daqui. Quem não diz o time conta como neutro, e a visão abaixo ignora neutros. */
UCLASS()
class APersonagemComTime : public ACharacter, public IGenericTeamAgentInterface
{
    GENERATED_BODY()
public:
    virtual void SetGenericTeamId(const FGenericTeamId& Novo) override { Time = Novo.GetId(); }
    virtual FGenericTeamId GetGenericTeamId() const override { return FGenericTeamId(Time); }

    UPROPERTY(EditAnywhere, Category = "Time") uint8 Time = 1; // 0 no Blueprint do jogador, 1 no dos inimigos. Números diferentes são inimigos entre si
};
// fim: time
