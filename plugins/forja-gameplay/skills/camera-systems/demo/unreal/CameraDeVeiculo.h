// trecho: veiculo
#pragma once
#include "CoreMinimal.h"
#include "Camera/CameraComponent.h"
#include "ContasDaCamera.h"
#include "PerseguicaoDoVeiculo.h"
#include "CameraDeVeiculo.generated.h"

/** No veículo, presa à raiz. A engine chama GetCameraView no fim do quadro, depois da física e de todos os Ticks: não precisa de Tick nem de Spring Arm. */
UCLASS(ClassGroup = (Camera), meta = (BlueprintSpawnableComponent))
class UCameraDeVeiculo : public UCameraComponent
{
    GENERATED_BODY()
public:
    virtual void GetCameraView(float DeltaTime, FMinimalViewInfo& DesiredView) override;

    /** Chame depois de teleportar o veículo. */
    UFUNCTION(BlueprintCallable, Category = "Camera") void Cortar() { bCortar = true; }

    FPerseguicaoDoVeiculo Seguir;
    UPROPERTY(EditAnywhere, Category = "Camera") float Centro = 100.f; // cm acima da raiz do veículo: daqui sai a esfera que procura parede
    UPROPERTY(EditAnywhere, Category = "Camera") float Raio = 25.f;    // cm da esfera

private:
    FBracoDaCamera Braco;
    bool bCortar = true;
};
// fim: veiculo
