// trecho: corpo
#include "BauQueLembra.h"
#include "IdDeSave.h"
#include "Serialization/Archive.h"

ABauQueLembra::ABauQueLembra() { Id = CreateDefaultSubobject<UIdDeSave>(TEXT("IdDeSave")); }

void ABauQueLembra::BeginPlay()
{
    Super::BeginPlay(); // aqui dentro o UIdDeSave já devolveu os campos
    MostrarTampa(bAberto);
}

int32 ABauQueLembra::Abrir()
{
    const int32 Ganhou = bAberto ? 0 : Moedas;
    bAberto = true;
    Moedas = 0;
    MostrarTampa(true);
    return Ganhou;
}

void ABauQueLembra::Serialize(FArchive& Ar)
{
    Super::Serialize(Ar); // a engine lê e grava os UPROPERTY
    Ar.UsingCustomVersion(FVersaoDaPartida::GUID);
    if (Ar.IsLoading() && Ar.IsSaveGame()) { Moedas = MoedasDeHoje(Moedas, Ar.CustomVer(FVersaoDaPartida::GUID)); }
}
// fim: corpo
