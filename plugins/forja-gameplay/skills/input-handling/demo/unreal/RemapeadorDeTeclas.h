// trecho: remapeador
#pragma once
#include "CoreMinimal.h"
#include "InputCoreTypes.h"
#include "Subsystems/LocalPlayerSubsystem.h"
#include "RemapeadorDeTeclas.generated.h"

class UEnhancedInputUserSettings;

/** Um por jogador local, criado pela engine. Em Blueprint: Get Remapeador De Teclas. As linhas são os nomes dados em Player Mappable Key Settings. */
UCLASS()
class URemapeadorDeTeclas : public ULocalPlayerSubsystem
{
    GENERATED_BODY()
public:
    /** Ligue no On Key Selected do widget Input Key Selector. Devolve true se trocou. Senão, JaUsadaEm diz a linha que tem a tecla; vazio, a troca falhou, e o log diz por quê. */
    UFUNCTION(BlueprintCallable, Category = "Controles") bool Trocar(FName Linha, FKey Nova, FName& JaUsadaEm);
    UFUNCTION(BlueprintCallable, Category = "Controles") void Restaurar();
    UFUNCTION(BlueprintPure, Category = "Controles") FKey TeclaDe(FName Linha, bool bControle) const;

private:
    UEnhancedInputUserSettings* Ajustes() const;
};
// fim: remapeador
