// trecho: corpo
#include "IdDeSave.h"
#include "EstadoDaPartida.h"
#include "GameFramework/Actor.h"
#include "Partida.h"
#include "Serialization/MemoryReader.h"
#include "Serialization/MemoryWriter.h"
#include "Serialization/ObjectAndNameAsStringProxyArchive.h"
#include "UObject/ObjectSaveContext.h"
#include "VersaoDaPartida.h"

#if WITH_EDITOR
// A engine já dá um GUID a cada ator e troca o de quem foi duplicado. Só que ele não existe no jogo empacotado: esta é a cópia, feita ao salvar a fase e ao cozinhar.
void UIdDeSave::PreSave(FObjectPreSaveContext Contexto)
{
    Super::PreSave(Contexto);
    if (GetOwner() && !IsTemplate()) { Id = GetOwner()->GetActorGuid(); }
}
#endif

void UIdDeSave::BeginPlay()
{
    Super::BeginPlay();
    UPartida* Partida = UPartida::De(*GetOwner());
    if (!Partida) { return; }
    if (!Id.IsValid())
    {
        if (GetOwner()->bNetStartup) { UE_LOG(LogTemp, Error, TEXT("%s está na fase sem identificador. Salve a fase no editor."), *GetOwner()->GetName()); return; }
        bNasceuNoJogo = true;
        Id = Partida->IdDeQuemNasceu(*GetOwner());
    }
    if (!Partida->Entrar(*this)) { UE_LOG(LogTemp, Error, TEXT("%s tem o identificador de outro ator, e não será salvo."), *GetOwner()->GetName()); }
}

void UIdDeSave::EndPlay(const EEndPlayReason::Type Motivo)
{
    if (UPartida* Partida = UPartida::De(*GetOwner())) { Partida->Sair(*this, Motivo == EEndPlayReason::Destroyed); }
    Super::EndPlay(Motivo);
}

FAtorSalvo UIdDeSave::Fotografar() const
{
    AActor* Ator = GetOwner();
    FAtorSalvo Foto;
    Foto.Versao = FVersaoDaPartida::Atual;
    FMemoryWriter Bytes(Foto.Campos, true);
    FObjectAndNameAsStringProxyArchive Ar(Bytes, false);
    Ar.ArIsSaveGame = true; // só os campos marcados com SaveGame
    Ar.ArNoDelta = true;    // também o campo igual ao valor inicial da classe: sem isto, o baú esvaziado volta cheio
    Ator->Serialize(Ar);
    Foto.bTemLugar = bGuardarLugar || bNasceuNoJogo;
    if (Foto.bTemLugar) { Foto.Lugar = Ator->GetActorTransform(); }
    if (bNasceuNoJogo) { Foto.Classe = FSoftClassPath(Ator->GetClass()); }
    return Foto;
}

void UIdDeSave::Aplicar(const FAtorSalvo& Foto)
{
    AActor* Ator = GetOwner();
    if (Foto.bSumiu) { Ator->Destroy(); return; }
    FMemoryReader Bytes(Foto.Campos, true);
    FObjectAndNameAsStringProxyArchive Ar(Bytes, true);
    Ar.ArIsSaveGame = true;
    Ar.SetCustomVersion(FVersaoDaPartida::GUID, Foto.Versao, TEXT("Partida")); // sem isto, o ator acha que os bytes são da versão atual e não converte nada
    Ator->Serialize(Ar);
    if (Foto.bTemLugar) { Ator->SetActorTransform(Foto.Lugar, false, nullptr, ETeleportType::ResetPhysics); }
}
// fim: corpo
