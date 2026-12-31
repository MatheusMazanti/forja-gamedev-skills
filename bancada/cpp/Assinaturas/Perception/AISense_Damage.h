#pragma once
#include "Perception/AISense.h"
class UAISense_Damage : public UAISense // doc: Runtime/AIModule/UAISense_Damage
{
public:
    static void ReportDamageEvent(UObject* WorldContextObject, AActor* DamagedActor, AActor* Instigator, float DamageAmount, FVector EventLocation, FVector HitLocation, FName Tag = NAME_None);
};
