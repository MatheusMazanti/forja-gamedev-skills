// trecho: braco
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/SpringArmComponent.h"
#include "ContasDaCamera.h"
#include "BracoDeTerceiraPessoa.generated.h"

/** O Spring Arm da engine, com duas trocas: a mola não depende da taxa de quadros, e a volta depois da parede é devagar. */
UCLASS(ClassGroup = (Camera), meta = (BlueprintSpawnableComponent))
class UBracoDeTerceiraPessoa : public USpringArmComponent
{
    GENERATED_BODY()
public:
    UBracoDeTerceiraPessoa();

    UPROPERTY(EditAnywhere, Category = "Camera") FVector Ombro = FVector::ZeroVector; // use no lugar de Socket Offset, que este componente escreve

protected:
    virtual void UpdateDesiredArmLocation(bool bDoTrace, bool bDoLocationLag, bool bDoRotationLag, float DeltaTime) override;
    virtual FVector BlendLocations(const FVector& DesiredArmLocation, const FVector& TraceHitLocation, bool bHitSomething, float DeltaTime) override;

private:
    FCentroDaCamera Centro;
    FBracoDaCamera Braco;
};
// fim: braco
