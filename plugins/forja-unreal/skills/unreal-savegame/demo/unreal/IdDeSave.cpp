// trecho: corpo
#include "IdDeSave.h"
#include "Engine/LevelStreaming.h"
#include "EstadoDaPartida.h"
#include "GameFramework/Actor.h"
#include "LevelUtils.h"
#include "Partida.h"
#include "Serialization/MemoryReader.h"
#include "Serialization/MemoryWriter.h"
#include "Serialization/ObjectAndNameAsStringProxyArchive.h"
#include "UObject/ObjectSaveContext.h"
#include "VersaoDaPartida.h"

#if WITH_EDITOR
// A engine já dá um GUID a cada ator e troca o de quem foi duplicado. O da instância separa duas cópias da mesma Level Instance.
static FGuid GuidDoEditor(const AActor& Ator)
{
    const FGuid DaInstancia = Ator.GetActorInstanceGuid();
    return DaInstancia.IsValid() ? DaInstancia : Ator.GetActorGuid();
}

// No jogo empacotado esse GUID não existe. Esta é a cópia, feita ao salvar a fase e ao cozinhar.
void UIdDeSave::PreSave(FObjectPreSaveContext Contexto)
{
    Super::PreSave(Contexto);
    if (GetOwner() && !IsTemplate()) { Id = GuidDoEditor(*GetOwner()); }
}
#endif

void UIdDeSave::BeginPlay()
{
    Super::BeginPlay();
    UPartida* Partida = UPartida::De(*GetOwner());
    if (!Partida) { return; }
    if (GetOwner()->bNetStartup) // veio no arquivo da fase
    {
#if WITH_EDITOR
        Id = GuidDoEditor(*GetOwner()); // a fase pode não ter sido salva depois de ganhar o componente
#endif
        if (!Id.IsValid()) { UE_LOG(LogTemp, Error, TEXT("%s está na fase sem identificador, e não será salvo."), *GetOwner()->GetName()); return; }
        const ULevelStreaming* Sala = FLevelUtils::FindStreamingLevel(GetOwner()->GetLevel());
        IdAqui = Sala ? IdNaSala(Id, Sala->LevelTransform) : Id;
    }
    else if (!IdAqui.IsValid())
    {
        bNasceuNoJogo = true;
        IdAqui = Partida->IdDeQuemNasceu(*GetOwner());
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
