// trecho: grupos
#pragma once
#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "VezDeAtacar.h"
#include "GruposDeInimigos.generated.h"

/** Uma vez de atacar para cada grupo da fase. A engine cria este objeto sozinha, um por mundo. */
UCLASS()
class UGruposDeInimigos : public UWorldSubsystem
{
    GENERATED_BODY()
public:
    /** Quem cria o grupo é o primeiro inimigo dele, e o máximo é o desse inimigo. */
    FVezDeAtacar& Vez(FName Grupo, int32 Maximo)
    {
        TUniquePtr<FVezDeAtacar>& Guardada = Vezes.FindOrAdd(Grupo);
        if (!Guardada) { Guardada = MakeUnique<FVezDeAtacar>(Maximo); } // fora do mapa: o endereço não muda quando ele cresce
        return *Guardada;
    }

private:
    TMap<FName, TUniquePtr<FVezDeAtacar>> Vezes;
};
// fim: grupos
