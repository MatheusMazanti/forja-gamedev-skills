// trecho: registro
#include "VersaoDaPartida.h"
#include "Serialization/CustomVersion.h"

// Gere o seu GUID uma vez (Tools > New GUID no Visual Studio, ou uuidgen) e não troque mais.
const FGuid FVersaoDaPartida::GUID(0x6B1F0C52, 0x4D2A4E77, 0x9A3385D1, 0x20C7FE48);
static FCustomVersionRegistration RegistroDaVersaoDaPartida(FVersaoDaPartida::GUID, FVersaoDaPartida::Atual, TEXT("Partida"));
// fim: registro
