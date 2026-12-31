// trecho: contexto-cabecalho
#pragma once
#include "CoreMinimal.h"
#include "EnvironmentQuery/EnvQueryContext.h"
#include "EnvQueryContext_Lugar.generated.h"

/** O último lugar conhecido do alvo, para centrar pontos em volta dele e medir distância e visão. */
UCLASS()
class UEnvQueryContext_Lugar : public UEnvQueryContext
{
    GENERATED_BODY()
public:
    virtual void ProvideContext(FEnvQueryInstance& Consulta, FEnvQueryContextData& Dados) const override;
};
// fim: contexto-cabecalho
