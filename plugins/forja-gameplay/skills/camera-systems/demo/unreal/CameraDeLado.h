// trecho: lado
#pragma once
#include "CoreMinimal.h"
#include "Camera/CameraComponent.h"
#include "SeguirDeLado.h"
#include "CameraDeLado.generated.h"

/** No personagem de uma fase vista de lado. A fase anda no eixo Y do mundo, e a câmera olha para +X. */
UCLASS(ClassGroup = (Camera), meta = (BlueprintSpawnableComponent))
class UCameraDeLado : public UCameraComponent
{
    GENERATED_BODY()
public:
    virtual void GetCameraView(float DeltaTime, FMinimalViewInfo& DesiredView) override;

    FSeguirDeLado Seguir;
    UPROPERTY(EditAnywhere, Category = "Camera") float Distancia = 900.f; // cm: com 90 graus na horizontal, a tela mostra 18 m
    UPROPERTY(EditAnywhere, Category = "Camera") FVector2D Min = FVector2D(-100000., -100000.); // até onde vai o centro da tela: Y e Z do mundo
    UPROPERTY(EditAnywhere, Category = "Camera") FVector2D Max = FVector2D(100000., 100000.);
};
// fim: lado
