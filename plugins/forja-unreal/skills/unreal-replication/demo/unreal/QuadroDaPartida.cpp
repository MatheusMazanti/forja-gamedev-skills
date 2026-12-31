// trecho: quadro-corpo
#include "QuadroDaPartida.h"
#include "Net/UnrealNetwork.h"

void AQuadroDaPartida::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(AQuadroDaPartida, AcabaEm);
}
// fim: quadro-corpo
