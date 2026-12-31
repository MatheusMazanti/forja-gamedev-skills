// trecho: contexto
#include "EnvQueryContext_Lugar.h"
#include "ControladorComSentidos.h"
#include "EnvironmentQuery/Items/EnvQueryItemType_Point.h"
#include "GameFramework/Pawn.h"

void UEnvQueryContext_Lugar::ProvideContext(FEnvQueryInstance& Consulta, FEnvQueryContextData& Dados) const
{
    UObject* Quem = Consulta.Owner.Get(); // o corpo, na maioria das vezes; o controlador, se você consultou por ele
    const APawn* Corpo = Cast<APawn>(Quem);
    const AControladorComSentidos* Mente = Corpo ? Cast<AControladorComSentidos>(Corpo->GetController()) : Cast<AControladorComSentidos>(Quem);
    if (Mente) { UEnvQueryItemType_Point::SetContextHelper(Dados, Mente->Lugar); } // sem controlador, a consulta falha, que é o certo
}
// fim: contexto
