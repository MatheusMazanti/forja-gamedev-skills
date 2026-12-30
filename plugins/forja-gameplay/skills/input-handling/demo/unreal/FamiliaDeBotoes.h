// trecho: familia
#pragma once
#include "CoreMinimal.h"

/** Que desenho de botão mostrar. O nome vira o começo do nome da imagem: "ps_", "xbox_". */
struct FFamiliaDeBotoes
{
    /** Aparelho: FHardwareDeviceIdentifier::HardwareDeviceIdentifier. */
    static FName De(const FString& Aparelho, bool bControle, bool bToque)
    {
        if (bToque) { return FName(TEXT("toque")); }
        if (!bControle) { return FName(TEXT("teclado")); }
        if (Aparelho.Contains(TEXT("Dual"))) { return FName(TEXT("ps")); } // DualSense, DualShock4
        if (Aparelho.Contains(TEXT("Switch")) || Aparelho.Contains(TEXT("JoyCon"))) { return FName(TEXT("nintendo")); }
        return FName(TEXT("xbox")); // o desenho de quem não se conhece
    }
};
// fim: familia
