// trecho: tarefa-cabecalho
#pragma once
#include "CoreMinimal.h"
#include "Tasks/StateTreeAITask.h"
#include "TarefaDeGolpe.generated.h"

class AAIController;

/** O que é de cada inimigo mora aqui, e não na tarefa: ela é uma só para todos. */
USTRUCT()
struct FTarefaDeGolpeDados
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, Category = "Context") TObjectPtr<AAIController> Controlador; // Context: a State Tree preenche sozinha
    UPROPERTY(EditAnywhere, Category = "Input") TObjectPtr<AActor> Alvo;                 // Input: ligue a Alvo do controlador
};

/** Bate no Alvo e termina quando o descanso acaba. */
USTRUCT(meta = (DisplayName = "Golpear", Category = "Forja"))
struct FTarefaDeGolpe : public FStateTreeAIActionTaskBase
{
    GENERATED_BODY()
    using FInstanceDataType = FTarefaDeGolpeDados;

    virtual const UStruct* GetInstanceDataType() const override { return TBaseStructure<FInstanceDataType>::Get(); }
    virtual EStateTreeRunStatus EnterState(FStateTreeExecutionContext& Contexto, const FStateTreeTransitionResult& Transicao) const override;
    virtual EStateTreeRunStatus Tick(FStateTreeExecutionContext& Contexto, const float Dt) const override;
    virtual void ExitState(FStateTreeExecutionContext& Contexto, const FStateTreeTransitionResult& Transicao) const override;
};
// fim: tarefa-cabecalho
