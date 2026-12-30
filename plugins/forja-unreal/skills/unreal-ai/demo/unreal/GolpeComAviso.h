// trecho: golpe
#pragma once
#include "CoreMinimal.h"
#include "GolpeComAviso.generated.h"

UENUM(BlueprintType)
enum class EFaseDoGolpe : uint8 { Parado, Aviso, Golpe, Descanso };

/** Um golpe que dá para ler e escapar. A direção trava no começo do aviso. Os números são os de enemy-ai. */
USTRUCT(BlueprintType)
struct FGolpeComAviso
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, Category = "Golpe") float Alcance = 180.f; // cm, entre os centros
    UPROPERTY(EditAnywhere, Category = "Golpe") float Arco = 120.f;    // graus, de ponta a ponta
    UPROPERTY(EditAnywhere, Category = "Golpe") float Aviso = 0.45f;   // s
    UPROPERTY(EditAnywhere, Category = "Golpe") float Golpe = 0.15f;   // s
    UPROPERTY(EditAnywhere, Category = "Golpe") float Descanso = 0.9f; // s

    void Comecar(const FVector& De, const FVector& Ate) { Direcao = (Ate - De).GetSafeNormal2D(); Agora = EFaseDoGolpe::Aviso; T = 0.f; }
    void Cancelar() { Agora = EFaseDoGolpe::Parado; }

    /** Devolve true no passo em que o golpe pega. */
    bool Passo(const FVector& De, const FVector& Ate, bool bParede, float Dt)
    {
        T += Dt;
        if (Agora == EFaseDoGolpe::Aviso && T >= Aviso) { Agora = EFaseDoGolpe::Golpe; T = 0.f; return false; }
        if (Agora == EFaseDoGolpe::Descanso && T >= Descanso) { Agora = EFaseDoGolpe::Parado; }
        if (Agora != EFaseDoGolpe::Golpe || T < Golpe) { return false; }
        Agora = EFaseDoGolpe::Descanso;
        T = 0.f;
        return !bParede && FVector::Dist(De, Ate) <= Alcance * 1.1f && NoArco(De, Ate); // distância não basta: rolar para as costas salva
    }

    EFaseDoGolpe Fase() const { return Agora; }
    FVector Frente() const { return Direcao; }

private:
    bool NoArco(const FVector& De, const FVector& Ate) const
    {
        const FVector Rumo = (Ate - De).GetSafeNormal2D();
        return Rumo.IsZero() || FVector::DotProduct(Direcao, Rumo) >= FMath::Cos(FMath::DegreesToRadians(Arco / 2.f));
    }
    FVector Direcao = FVector::ForwardVector;
    EFaseDoGolpe Agora = EFaseDoGolpe::Parado;
    float T = 0.f;
};
// fim: golpe
