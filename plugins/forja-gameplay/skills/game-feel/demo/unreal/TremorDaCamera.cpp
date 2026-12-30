// trecho: tremor-corpo
#include "TremorDaCamera.h"
#include "Camera/CameraTypes.h"
#include "Engine/World.h"

bool UTremorDaCamera::ModifyCamera(float DeltaTime, FMinimalViewInfo& InOutPOV)
{
    // DeltaTime anda a 5% na pausa do golpe, e é justamente nela que a tela precisa tremer.
    const FVector S = Tremor.Passo(FMath::Min(GetWorld()->DeltaRealTimeSeconds, 0.1f));
    InOutPOV.Location += InOutPOV.Rotation.RotateVector(FVector(0., S.X, S.Y));
    InOutPOV.Rotation.Roll += S.Z;
    return false; // os outros modificadores continuam
}
// fim: tremor-corpo
