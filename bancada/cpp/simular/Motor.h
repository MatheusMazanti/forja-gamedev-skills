#pragma once
// Segunda parte do motor de mentira: entra depois do código da skill, e dá corpo às funções da engine que ele chama.
// Cada bloco imita a regra da Unreal que importa para o save. O que isto NÃO prova: que a engine de verdade segue a regra.
#include "Engine/Engine.h"
#include "Misc/CoreDelegates.h"
#include <deque>
#include <map>

static int32 Reprovadas = 0;
#define CONFERE(Condicao) do { if (!(Condicao)) { Reprovadas++; std::printf("    REPROVOU na linha %d: %s\n", __LINE__, #Condicao); } } while (0)
#define EXIGE(Condicao) do { CONFERE(Condicao); if (!(Condicao)) { return; } } while (0) // o resto do caso depende disto

// ---------- A espera das outras threads
static std::deque<std::shared_ptr<FTrabalho>> Espera;
static int32 Gravando = 0, MaxGravando = 0;
std::shared_ptr<FTrabalho> PorNaEspera(std::function<void()> Fazer)
{
    Espera.push_back(std::make_shared<FTrabalho>(FTrabalho{Fazer}));
    return Espera.back();
}
std::shared_ptr<FTrabalho> PorNoDisco(std::function<void()> Gravar)
{
    MaxGravando = FMath::Max(MaxGravando, ++Gravando);
    return PorNaEspera([Gravar]() { Gravar(); Gravando--; });
}
static void TerminarTudo()
{
    while (!Espera.empty()) { const auto Primeiro = Espera.front(); Espera.pop_front(); Primeiro->Terminar(); }
}

// ---------- O disco: um conjunto de slots com bytes, que pode encher
static std::map<FString, TArray<uint8>> Disco;
static bool bDiscoCheio = false;
bool UGameplayStatics::DoesSaveGameExist(const FString& Slot, const int32) { return Disco.count(Slot) > 0; }
bool UGameplayStatics::DeleteGameInSlot(const FString& Slot, const int32) { return Disco.erase(Slot) > 0; }
bool UGameplayStatics::SaveDataToSlot(const TArray<uint8>& Bytes, const FString& Slot, const int32)
{
    if (!bDiscoCheio) { Disco[Slot] = Bytes; }
    return !bDiscoCheio;
}
bool UGameplayStatics::LoadDataFromSlot(TArray<uint8>& Bytes, const FString& Slot, const int32)
{
    if (!Disco.count(Slot)) { return false; }
    Bytes = Disco[Slot];
    return true;
}

// ---------- O objeto do save e os bytes dele
// Os bytes são o número de uma cópia guardada aqui. O que importa é que ela não muda mais, mesmo que o jogo continue.
static std::vector<USaveGame*> Copias;
static USaveGame* Copiar(const USaveGame* Objeto)
{
    if (const UPartidaSalva* Salva = Cast<UPartidaSalva>(Objeto)) { return new UPartidaSalva(*Salva); }
    return new UListaDeSaves(*Cast<UListaDeSaves>(Objeto));
}
template <class T> T* DuplicateObject(const TObjectPtr<T>& Objeto, UObject*, const FName) { return new T(*Objeto); }
USaveGame* UGameplayStatics::CreateSaveGameObject(TSubclassOf<USaveGame> Classe)
{
    if (Classe.Get() == UPartidaSalva::StaticClass()) { return new UPartidaSalva; }
    return new UListaDeSaves;
}
bool UGameplayStatics::SaveGameToMemory(USaveGame* Objeto, TArray<uint8>& Bytes)
{
    int32 Numero = int32(Copias.size());
    Copias.push_back(Copiar(Objeto));
    Bytes.Empty();
    FMemoryWriter Ar(Bytes);
    Ar << Numero;
    return true;
}
USaveGame* UGameplayStatics::LoadGameFromMemory(const TArray<uint8>& Bytes)
{
    int32 Numero = 0;
    FMemoryReader Ar(Bytes);
    Ar << Numero;
    return Copiar(Copias[size_t(Numero)]);
}
USaveGame* UGameplayStatics::LoadGameFromSlot(const FString& Slot, const int32) { return LoadGameFromMemory(Disco[Slot]); }
void UGameplayStatics::AsyncSaveGameToSlot(USaveGame* Objeto, const FString& Slot, const int32 Usuario, FAsyncSaveGameToSlotDelegate Depois)
{
    TArray<uint8> Bytes;
    SaveGameToMemory(Objeto, Bytes); // já, na thread do jogo; só a escrita fica para a outra
    PorNoDisco([=]() { const bool bDeuCerto = SaveDataToSlot(Bytes, Slot, Usuario); PorNaEspera([=]() { Depois.Chamar(Slot, Usuario, bDeuCerto); }); });
}

// ---------- O mundo aberto: há chão a até 256 m do meio das células carregadas, o alcance padrão do World Partition
static bool bMundoAberto = false;
static double MeioDasCelulas = 0; // cm, no eixo X
static bool ChaoCarregado(const FVector& Onde) { return !bMundoAberto || std::abs(Onde.X - MeioDasCelulas) < 25600; }
bool UWorld::IsPartitionedWorld() const { return bMundoAberto; }
template <> UWorldPartitionSubsystem* UWorld::GetSubsystem() const { static UWorldPartitionSubsystem Celulas; return &Celulas; }
bool UWorldPartitionSubsystem::IsStreamingCompleted(EWorldPartitionRuntimeCellState Estado, const TArray<FWorldPartitionStreamingQuerySource>& Onde, bool) const
{
    CONFERE(Estado == EWorldPartitionRuntimeCellState::Activated); // carregada e ainda não ativa, a célula não segura ninguém
    CONFERE(Onde[0].bSpatialQuery && Onde[0].Radius > 0);          // sem isto, a pergunta não é sobre um lugar
    return ChaoCarregado(Onde[0].Location);
}

// ---------- O jogador: um corpo só, e nenhum no menu
static APawn* Corpo = nullptr;
static bool bCaindo = false, bAnda = true;
static UPawnMovementComponent Pernas;
APawn* UGameplayStatics::GetPlayerPawn(const UObject*, int32) { return Corpo; }
struct ACorpo : APawn { virtual UPawnMovementComponent* GetMovementComponent() const override { return &Pernas; } };
bool UMovementComponent::IsFalling() const { return bCaindo; }
void UActorComponent::SetComponentTickEnabled(bool bLigado) { bAnda = bLigado; }

// ---------- Os atores: a ficha é o que a engine sabe de cada um
struct FFicha
{
    FTransform Lugar;
    FGuid GuidDoEditor;
    ULevelStreaming* Sala = nullptr; // o nível em que ele está, quando não é o da fase
    UIdDeSave* Componente = nullptr;
    bool bVivo = false, bTampaAberta = false;
};
static std::map<const AActor*, FFicha> Fichas;
static std::map<const UActorComponent*, AActor*> Donos;

template <class T> T* UObject::CreateDefaultSubobject(FName, bool)
{
    T* Componente = new T;
    Donos[Componente] = static_cast<AActor*>(this);
    Fichas[Donos[Componente]].Componente = Componente;
    return Componente;
}
AActor* UActorComponent::GetOwner() const { return Donos.at(this); }
bool UObject::IsTemplate() const { return false; }
FString UObject::GetName() const { return TEXT("Ator"); } // só para a mensagem de erro
FTransform AActor::GetActorTransform() const { return Fichas[this].Lugar; }
FVector AActor::GetActorLocation() const { return Fichas[this].Lugar.GetLocation(); }
bool AActor::SetActorTransform(const FTransform& Lugar, bool, FHitResult*, ETeleportType) { Fichas[this].Lugar = Lugar; return true; }
bool AActor::TeleportTo(const FVector& Onde, const FRotator&, bool, bool) { Fichas[this].Lugar.SetLocation(Onde); return true; }

/** O GUID do editor, e o da instância, que só a Level Instance embutida tem. */
const FGuid& AActor::GetActorGuid() const { return Fichas[this].GuidDoEditor; }
const FGuid& AActor::GetActorInstanceGuid() const { static const FGuid Nenhum; return Nenhum; }

/** ULevel é só um nome nas assinaturas. Aqui, o nível de um ator é a própria sala. */
ULevel* AActor::GetLevel() const { return reinterpret_cast<ULevel*>(Fichas[this].Sala); }
ULevelStreaming* FLevelUtils::FindStreamingLevel(const ULevel* Nivel) { return reinterpret_cast<ULevelStreaming*>(const_cast<ULevel*>(Nivel)); }

// O componente começa dentro do Super::BeginPlay() do ator, e termina junto com ele.
void UActorComponent::BeginPlay() {}
void UActorComponent::EndPlay(const EEndPlayReason::Type) {}
void AActor::BeginPlay() { Fichas[this].Componente->BeginPlay(); }
void AActor::EndPlay(const EEndPlayReason::Type Motivo) { Fichas[this].Componente->EndPlay(Motivo); }
static void Entra(AActor& Ator) { Fichas[&Ator].bVivo = true; Ator.BeginPlay(); }
static void Sai(AActor& Ator, EEndPlayReason::Type Motivo)
{
    if (!Fichas[&Ator].bVivo) { return; }
    Fichas[&Ator].bVivo = false;
    Ator.EndPlay(Motivo);
}
bool AActor::Destroy(bool, bool) { Sai(*this, EEndPlayReason::Destroyed); return true; }

/** Os que estão no mundo agora. */
static std::vector<AActor*> Vivos()
{
    std::vector<AActor*> Lista;
    for (const auto& [Ator, Ficha] : Fichas) { if (Ficha.bVivo) { Lista.push_back(const_cast<AActor*>(Ator)); } }
    return Lista;
}

// ---------- O baú: o filho em Blueprint, com zero moedas na classe e o valor de cada um na fase
struct ABauDoJogo : ABauQueLembra
{
    ABauDoJogo() { Moedas = 0; }
    using ABauQueLembra::Moedas;
    using ABauQueLembra::bAberto;
};
void ABauQueLembra::MostrarTampa(bool bAberta) { Fichas[this].bTampaAberta = bAberta; }

/** O que a engine enxerga e o jogo não: ela preenche até campo private. O .generated.h da simulação a declara amiga de cada classe. */
struct FEngine { static FGuid& Id(UIdDeSave& Componente) { return Componente.Id; } };

/** Veio no arquivo da fase. No editor, o ator tem GUID; empacotado, só o que foi copiado para o componente. */
static ABauDoJogo& DaFase(const FGuid& Guid, int32 Moedas, ULevelStreaming* Sala = nullptr)
{
    ABauDoJogo* Bau = new ABauDoJogo;
    Bau->bNetStartup = true;
    Bau->Moedas = Moedas;
    Fichas[Bau].Sala = Sala;
    if (WITH_EDITOR) { Fichas[Bau].GuidDoEditor = Guid; } else { FEngine::Id(*Fichas[Bau].Componente) = Guid; }
    Entra(*Bau);
    return *Bau;
}

/** Nasceu durante o jogo: o item largado no chão. */
static ABauDoJogo& Largar(double X)
{
    ABauDoJogo* Item = new ABauDoJogo;
    Fichas[Item].Lugar = FTransform(FVector(X, 0, 0));
    Entra(*Item);
    return *Item;
}
static int32 ItensNoChao() { int32 N = 0; for (const AActor* Ator : Vivos()) { N += Ator->bNetStartup ? 0 : 1; } return N; }

// A partida cria o item em dois passos: entre um e outro, o BeginPlay ainda não rodou.
template <> AActor* UWorld::SpawnActorDeferred(UClass*, const FTransform& Lugar, AActor*, APawn*, ESpawnActorCollisionHandlingMethod)
{
    AActor* Ator = new ABauDoJogo;
    Fichas[Ator].Lugar = Lugar;
    return Ator;
}
void AActor::FinishSpawning(const FTransform&, bool) { Entra(*this); }

/** Só existe uma classe de ator aqui. bClasseSumiu é a classe renomeada depois do save. */
static bool bClasseSumiu = false;
UClass* UObject::GetClass() const { return ABauQueLembra::StaticClass(); }
FSoftClassPath::FSoftClassPath(const UClass*) : Forja_Caminho(TEXT("/Game/BauDoJogo")) {}
template <> UClass* FSoftClassPath::TryLoadClass<AActor>() const { return bClasseSumiu ? nullptr : ABauQueLembra::StaticClass(); }

// ---------- Os campos do ator: vão os que têm SaveGame, e só os diferentes do valor inicial da classe. Com ArNoDelta, vão todos.
static std::map<const FArchive*, FArchive*> DeDentro; // o arquivo que o FObjectAndNameAsStringProxyArchive embrulha
FObjectAndNameAsStringProxyArchive::FObjectAndNameAsStringProxyArchive(FArchive& Dentro, bool)
{
    Forja_Lendo = Dentro.IsLoading();
    DeDentro[this] = &Dentro;
}
template <class T> static void UmCampo(FArchive& Bytes, bool bTodos, T& Valor, const T& Inicial)
{
    bool bVai = bTodos || Valor != Inicial;
    Bytes << bVai;
    if (bVai) { Bytes << Valor; }
}
void UObject::Serialize(FArchive& Ar)
{
    CONFERE(Ar.IsSaveGame()); // sem a marca, a engine gravaria o ator inteiro
    static const ABauDoJogo Classe;
    ABauDoJogo& Bau = static_cast<ABauDoJogo&>(*this);
    std::apply([&](auto... Campo) { (UmCampo(*DeDentro.at(&Ar), Ar.ArNoDelta, Bau.*Campo, Classe.*Campo), ...); }, ABauQueLembra::Forja_CamposDoSave());
}

// ---------- O tempo
static std::function<void()> Relogio;
static FTimerManager Relogios;
FTimerManager& UWorld::GetTimerManager() const { return Relogios; }
void FTimerManager::ClearTimer(FTimerHandle&) { Relogio = nullptr; }
template <> void FTimerManager::SetTimer(FTimerHandle&, UPartida* Quem, void (UPartida::*Funcao)(), float, bool, float) { Relogio = [=]() { (Quem->*Funcao)(); }; }
FDateTime FDateTime::UtcNow() { static int64 Agora = 0; return FDateTime(++Agora); }

/** Um quarto de segundo. O item sem chão cai 30 cm por vez, e a engine destrói o que passa de um metro. */
static void PassarTempo(int32 Vezes = 1)
{
    for (int32 i = 0; i < Vezes; i++)
    {
        for (AActor* Ator : Vivos())
        {
            FTransform& Lugar = Fichas[Ator].Lugar;
            if (Ator->bNetStartup || ChaoCarregado(Lugar.GetLocation())) { continue; }
            Lugar.SetLocation(Lugar.GetLocation() - FVector(0, 0, 30));
            if (Lugar.GetLocation().Z < -100) { Ator->Destroy(); }
        }
        if (Relogio) { Relogio(); }
    }
}

// ---------- O jogo e a viagem de uma fase para outra
static UGameInstance* Jogo = nullptr;
static UPartida* Partida = nullptr;
static UWorld* Mundo = nullptr;
static FString Fase, FasePedida;
static TMulticastDelegate<void(UWorld*, ETravelFailure::Type, const FString&)> ViagemFalhou;
UEngine* GEngine = new UEngine;
TMulticastDelegate<void()> FCoreDelegates::ApplicationWillEnterBackgroundDelegate;
TMulticastDelegate<void(UWorld*, ETravelFailure::Type, const FString&)>& UEngine::OnTravelFailure() { return ViagemFalhou; }
UWorld* UObject::GetWorld() const { return Mundo; }
template <> UGameInstance* AActor::GetGameInstance() const { return Jogo; }
template <> UPartida* UGameInstance::GetSubsystem() const { return Partida; }
void USubsystem::Initialize(FSubsystemCollectionBase&) {}
void USubsystem::Deinitialize() {}
FString UGameplayStatics::GetCurrentLevelName(const UObject*, bool) { return Fase; }
void UGameplayStatics::OpenLevel(const UObject*, FName Nome, bool, FString) { FasePedida = Nome.ToString(); } // só pede: a troca é no quadro seguinte

/** Fecha a fase, com EndPlay em todo mundo, e só então abre a outra. */
static void Viajar()
{
    CONFERE(!FasePedida.IsEmpty());
    for (AActor* Ator : Vivos()) { Sai(*Ator, EEndPlayReason::LevelTransition); }
    Fase = FasePedida;
    FasePedida = FString();
    Mundo = new UWorld;
    Corpo = Fase == TEXT("Menu") ? nullptr : new ACorpo;
    bCaindo = false;
    bAnda = true;
    if (Corpo) { Partida->ChegarNaFase(); } // no jogo, quem chama é o Game Mode da fase
}
static void IrPara(const TCHAR* Nome) { FasePedida = Nome; Viajar(); } // pelo jogo, sem passar pela partida
static void IrAoMenu() { IrPara(TEXT("Menu")); }

/** A fase pedida não existe. A engine avisa, às vezes mais de uma vez, e o mundo de antes continua. */
static void ViagemNaoSai()
{
    FasePedida = FString();
    for (const auto Motivo : {ETravelFailure::PackageMissing, ETravelFailure::ClientTravelFailure}) { ViagemFalhou.Ouvintes.Avisar(Mundo, Motivo, TEXT("")); }
}

/** O que a tela ouve. */
struct FTela
{
    TArray<EResultadoDoSave> Avisos;
    std::function<void()> AoOuvir;
    void Ouvir(EResultadoDoSave Resultado) { Avisos.Add(Resultado); if (AoOuvir) { AoOuvir(); } }
    bool Veio(const TArray<EResultadoDoSave>& Esperados) { const bool bIgual = Avisos == Esperados; Avisos.Empty(); return bIgual; }
};
static FTela Tela;

/** Abre o jogo do zero, no menu. Só o disco continua como estava. */
static void AbrirOJogo()
{
    Espera.clear(); Fichas.clear(); Donos.clear();
    ViagemFalhou = {}; FCoreDelegates::ApplicationWillEnterBackgroundDelegate = {};
    Gravando = MaxGravando = 0; MeioDasCelulas = 0; Relogio = nullptr; Corpo = nullptr; Tela = FTela();
    Fase = TEXT("Menu");
    FasePedida = FString();
    Mundo = new UWorld;
    Jogo = new UGameInstance;
    Partida = new UPartida;
    Partida->AoTerminar.AddDynamic(&Tela, &FTela::Ouvir);
    FSubsystemCollectionBase Colecao;
    Partida->Initialize(Colecao);
}
/** Fecha o processo. O que ainda não foi para o disco se perde. */
static void FecharOJogo() { Partida->Deinitialize(); Espera.clear(); }
