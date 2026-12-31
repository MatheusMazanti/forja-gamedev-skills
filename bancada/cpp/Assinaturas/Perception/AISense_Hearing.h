#pragma once
#include "Perception/AISense.h"
class UAISense_Hearing : public UAISense // doc: Runtime/AIModule/UAISense_Hearing
{
public:
    static void ReportNoiseEvent(UObject* WorldContextObject, FVector NoiseLocation, float Loudness = 1.f, AActor* Instigator = nullptr, float MaxRange = 0.f, FName Tag = NAME_None);
};
