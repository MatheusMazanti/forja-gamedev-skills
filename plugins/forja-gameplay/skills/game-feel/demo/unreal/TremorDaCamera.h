// trecho: tremor
#pragma once
#include "CoreMinimal.h"
#include "Camera/CameraModifier.h"
#include "ContasDoImpacto.h"
#include "TremorDaCamera.generated.h"

/** Entra por cima da câmera pronta, no fim do quadro. A câmera do jogo nunca vê o tremor, então ele não se acumula. */
UCLASS()
class UTremorDaCamera : public UCameraModifier
{
    GENERATED_BODY()
public:
    FTremorPorTrauma Tremor;
    virtual bool ModifyCamera(float DeltaTime, FMinimalViewInfo& InOutPOV) override;
};
// fim: tremor
