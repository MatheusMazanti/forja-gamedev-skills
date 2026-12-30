# Unreal: o código da partida

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9. Todos os nomes usados existem na 5.9; em uma 5.x mais velha, o compilador diz o que falta.

Além da lógica, os arquivos abaixo rodam sem mudança em um motor de mentira da Forja, que imita a regra da engine em cada ponto: gravação que demora, duas threads, disco cheio, fase que não abre, célula que sai e volta, item sem chão, sala repetida, versão velha e jogo empacotado. O que ele não prova: que a engine de verdade segue a regra imitada. Isso é o que se confere no editor.

| Arquivo | O que faz |
|---|---|
| `EstadoDaPartida.h` | o que se guarda de cada ator e do jogador, e as regras: quem sumiu não volta, quem nasceu no jogo é criado de novo, e o disco atende um pedido por vez |
| `VersaoDaPartida.h`, `.cpp` | o custom version do que os atores gravam |
| `PartidaSalva.h` | o objeto que vai para o slot, com moedas e missões, e a lista de slots |
| `IdDeSave.h`, `.cpp` | o componente: identificador, foto do ator e volta |
| `Partida.h`, `.cpp` | o subsistema: grava, carrega, apaga e recria |
| `BauQueLembra.h`, `.cpp` | um ator de exemplo |

Copie os dez para `Source/<SeuJogo>/`, e o `PartidaTestes.cpp` se quiser os testes. No `<SeuJogo>.Build.cs`, bastam `Core`, `CoreUObject` e `Engine`.

## O estado e as regras

```cpp demo/unreal/EstadoDaPartida.h#estado
#pragma once
#include "CoreMinimal.h"
#include "Misc/Guid.h"
#include "UObject/SoftObjectPath.h"
#include "EstadoDaPartida.generated.h"

/** Duas cópias da mesma sala, cada uma carregada como um nível, trazem os mesmos identificadores. O lugar em que a sala foi posta separa uma da outra. */
inline FGuid IdNaSala(const FGuid& Id, const FTransform& Sala)
{
    const FVector L = Sala.GetLocation();
    const auto Inteiro = [](double V) { return uint32(FMath::RoundToInt(V)); }; // cm e graus
    return FGuid(Id.A ^ Inteiro(Sala.Rotator().Yaw), Id.B ^ Inteiro(L.X), Id.C ^ Inteiro(L.Y), Id.D ^ Inteiro(L.Z));
}

/** O que o save lembra de um ator. */
USTRUCT()
struct FAtorSalvo
{
    GENERATED_BODY()

    UPROPERTY() int32 Versao = 0;       // a FVersaoDaPartida de quando os campos foram gravados
    UPROPERTY() TArray<uint8> Campos;   // os UPROPERTY(SaveGame) do ator
    UPROPERTY() bool bTemLugar = false;
    UPROPERTY() FTransform Lugar;
    UPROPERTY() bool bSumiu = false;    // foi recolhido, quebrado ou morto
    UPROPERTY() FSoftClassPath Classe;  // só de quem nasceu durante o jogo: ao voltar, é preciso criar de novo
};

USTRUCT()
struct FFaseSalva
{
    GENERATED_BODY()

    UPROPERTY() TMap<FGuid, FAtorSalvo> Atores;
};

/** O estado de todas as fases já visitadas. Vai inteiro para o save. */
USTRUCT()
struct FEstadoDaPartida
{
    GENERATED_BODY()

    UPROPERTY() TMap<FName, FFaseSalva> Fases;

    const FAtorSalvo* Achar(FName Fase, const FGuid& Id) const
    {
        const FFaseSalva* F = Fases.Find(Fase);
        return F ? F->Atores.Find(Id) : nullptr;
    }

    void Guardar(FName Fase, const FGuid& Id, const FAtorSalvo& Ator)
    {
        const FAtorSalvo* Antes = Achar(Fase, Id);
        if (Antes && Antes->bSumiu) { return; } // quem foi recolhido não volta porque alguém tirou outra foto
        Fases.FindOrAdd(Fase).Atores.Add(Id, Ator);
    }

    /** O ator saiu do jogo de vez. Quem estava na fase deixa uma marca, porque o arquivo da fase vai trazê-lo de novo. Quem nasceu no jogo é só esquecido. */
    void Sumiu(FName Fase, const FGuid& Id, bool bNasceuNoJogo)
    {
        FFaseSalva& F = Fases.FindOrAdd(Fase);
        F.Atores.Remove(Id);
        if (!bNasceuNoJogo) { FAtorSalvo Marca; Marca.bSumiu = true; F.Atores.Add(Id, Marca); }
    }

    /** Os atores que a fase não traz sozinha. */
    TArray<FGuid> ParaCriar(FName Fase) const
    {
        TArray<FGuid> Ids;
        if (const FFaseSalva* F = Fases.Find(Fase)) { for (const auto& Par : F->Atores) { if (!Par.Value.Classe.IsNull()) { Ids.Add(Par.Key); } } }
        return Ids;
    }
};

/** Onde o jogador volta ao carregar. */
USTRUCT()
struct FLugarDoJogador
{
    GENERATED_BODY()

    UPROPERTY() FName Fase;
    UPROPERTY() bool bSeguro = false; // falso: vale o Player Start
    UPROPERTY() FTransform Lugar;

    /** No meio de um pulo ou de uma queda, fica o último lugar salvo com o pé no chão. */
    void Anotar(FName FaseAtual, const FTransform& Onde, bool bNoChao)
    {
        if (Fase != FaseAtual) { Fase = FaseAtual; bSeguro = false; }
        if (bNoChao) { Lugar = Onde; bSeguro = true; }
    }
};

enum class EPassoDoDisco : uint8 { Gravar, Lista, Apagar, Comecar, Carregar };

struct FPassoDoDisco
{
    EPassoDoDisco Qual = EPassoDoDisco::Gravar;
    FString Slot;
    FName Fase; // só para Comecar

    bool operator==(const FPassoDoDisco& O) const { return Qual == O.Qual && Slot == O.Slot && Fase == O.Fase; }
};

/** Tudo que mexe no save passa por aqui, um por vez e na ordem do pedido. A engine não garante a ordem de duas gravações assíncronas: a foto velha poderia chegar por último e ficar. */
struct FFilaDoDisco
{
    FPassoDoDisco Agora; // o que está em curso

    /** Pedido igual ao último da espera não entra: quando chegar a vez dele, vai o estado mais novo. */
    void Pedir(EPassoDoDisco Qual, const FString& Slot = FString(), FName Fase = FName())
    {
        FPassoDoDisco P;
        P.Qual = Qual; P.Slot = Slot; P.Fase = Fase;
        if (Espera.IsEmpty() || !(Espera.Last() == P)) { Espera.Add(P); }
    }

    /** Passa o próximo para Agora. Devolve false se há um em curso ou se não falta nenhum. */
    bool Comecar()
    {
        if (bOcupada || Espera.IsEmpty()) { return false; }
        bOcupada = true;
        Agora = Espera[0];
        Espera.RemoveAt(0);
        return true;
    }

    void Terminar(bool bDeuCerto)
    {
        bOcupada = false;
        bFalhou = bFalhou || !bDeuCerto;
        bGravou = bGravou || Agora.Qual == EPassoDoDisco::Gravar || Agora.Qual == EPassoDoDisco::Lista;
    }

    /** Devolve true uma vez, quando a última gravação terminou e não falta nada. Antes disso, fechar o jogo perde alguma coisa. */
    bool Acabou(bool& bTudoCerto)
    {
        if (bOcupada || !Espera.IsEmpty() || !bGravou) { return false; }
        bTudoCerto = !bFalhou;
        bGravou = bFalhou = false;
        return true;
    }

    /** Com um pedido em curso, o próximo só anda depois. */
    bool Ocupada() const { return bOcupada; }

    /** Outra partida está na espera: o que se gravar agora iria para o slot errado. */
    bool VaiTrocar() const { return Espera.ContainsByPredicate([](const FPassoDoDisco& P) { return P.Qual == EPassoDoDisco::Comecar || P.Qual == EPassoDoDisco::Carregar; }); }

private:
    TArray<FPassoDoDisco> Espera;
    bool bOcupada = false, bGravou = false, bFalhou = false;
};
```

```cpp demo/unreal/VersaoDaPartida.h#versao
#pragma once
#include "CoreMinimal.h"
#include "Misc/Guid.h"

/** A versão do que os atores gravam. Só acrescente no fim: o número de cada linha já está no save dos jogadores. */
struct FVersaoDaPartida
{
    enum Tipo : int32
    {
        Primeira = 1,
        MoedasSoltas, // antes, o baú contava em sacos de 10

        // Acrescente a próxima acima desta linha.
        UmaDepoisDaUltima,
        Atual = UmaDepoisDaUltima - 1
    };
    static const FGuid GUID;
};
```

```cpp demo/unreal/VersaoDaPartida.cpp#registro
#include "VersaoDaPartida.h"
#include "Serialization/CustomVersion.h"

// Gere o seu GUID uma vez (Tools > New GUID no Visual Studio, ou uuidgen) e não troque mais.
const FGuid FVersaoDaPartida::GUID(0x6B1F0C52, 0x4D2A4E77, 0x9A3385D1, 0x20C7FE48);
static FCustomVersionRegistration RegistroDaVersaoDaPartida(FVersaoDaPartida::GUID, FVersaoDaPartida::Atual, TEXT("Partida"));
```

```cpp demo/unreal/PartidaSalva.h#salva
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/SaveGame.h"
#include "Misc/DateTime.h"
#include "EstadoDaPartida.h"
#include "VersaoDaPartida.h"
#include "PartidaSalva.generated.h"

/** O que não pertence a nenhum ator: missões, moedas, escolhas. Troque os campos pelos do seu jogo. */
USTRUCT(BlueprintType)
struct FProgresso
{
    GENERATED_BODY()

    UPROPERTY(BlueprintReadWrite, Category = "Save") int32 Moedas = 0;
    UPROPERTY(BlueprintReadWrite, Category = "Save") TArray<FName> Missoes; // as que já terminaram

    /** Leva o que foi lido até o jeito de hoje, como o Serialize do baú faz com os campos dele. */
    void Converter(int32 De) { if (De < FVersaoDaPartida::MoedasSoltas) { Moedas *= 10; } }
};

/** Um arquivo de save. */
UCLASS()
class UPartidaSalva : public USaveGame
{
    GENERATED_BODY()
public:
    UPROPERTY() int32 Versao = 0;
    UPROPERTY() FLugarDoJogador Jogador;
    UPROPERTY() FEstadoDaPartida Estado;
    UPROPERTY(BlueprintReadWrite, Category = "Save") FProgresso Progresso;
};

/** Uma linha do menu "Continuar". Não abre a partida para saber o que mostrar. */
USTRUCT(BlueprintType)
struct FResumoDoSlot
{
    GENERATED_BODY()

    UPROPERTY(BlueprintReadOnly, Category = "Save") FString Slot;
    UPROPERTY(BlueprintReadOnly, Category = "Save") FName Fase;
    UPROPERTY(BlueprintReadOnly, Category = "Save") FDateTime Quando;
};

/** A lista de slots, em um arquivo só dela: nem toda plataforma sabe listar os saves que tem. */
UCLASS()
class UListaDeSaves : public USaveGame
{
    GENERATED_BODY()
public:
    UPROPERTY() TArray<FResumoDoSlot> Slots;

    static void Esquecer(TArray<FResumoDoSlot>& Lista, const FString& Slot) { Lista.RemoveAll([&Slot](const FResumoDoSlot& R) { return R.Slot == Slot; }); }

    /** Troca a linha daquele slot e deixa a lista do mais novo para o mais velho. */
    static void Anotar(TArray<FResumoDoSlot>& Lista, const FResumoDoSlot& Novo)
    {
        Esquecer(Lista, Novo.Slot);
        Lista.Add(Novo);
        Lista.Sort([](const FResumoDoSlot& A, const FResumoDoSlot& B) { return A.Quando > B.Quando; });
    }
};
```

O mapa é separado por fase, e o identificador sozinho não basta: uma fase duplicada pelo *Content Browser* pode trazer os mesmos.

## O componente

```cpp demo/unreal/IdDeSave.h#cabecalho
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Misc/Guid.h"
#include "IdDeSave.generated.h"

struct FAtorSalvo;

/** Ponha em todo ator que o save precisa lembrar: baú, porta, item, inimigo. No ator, marque os campos com UPROPERTY(SaveGame). */
UCLASS(ClassGroup = (Save), meta = (BlueprintSpawnableComponent))
class UIdDeSave : public UActorComponent
{
    GENERATED_BODY()
public:
    /** Ligue em caixa, veículo e tudo que sai do lugar. */
    UPROPERTY(EditAnywhere, Category = "Save") bool bGuardarLugar = false;

    const FGuid& GetId() const { return IdAqui; }
    bool NasceuNoJogo() const { return bNasceuNoJogo; }
    FAtorSalvo Fotografar() const;
    void Aplicar(const FAtorSalvo& Foto);

    virtual void BeginPlay() override;
    virtual void EndPlay(const EEndPlayReason::Type Motivo) override;
#if WITH_EDITOR
    virtual void PreSave(FObjectPreSaveContext Contexto) override;
#endif

private:
    UPROPERTY(VisibleAnywhere, Category = "Save") FGuid Id; // o que está no arquivo da fase
    FGuid IdAqui;                                           // o que vale no save
    bool bNasceuNoJogo = false;
};
```

```cpp demo/unreal/IdDeSave.cpp#corpo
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
```

- **A engine lê e grava os campos sozinha.** `Ator->Serialize` percorre os `UPROPERTY`, e `ArIsSaveGame` faz ela pular os que não têm a marca. Campo novo não pede código nenhum.
- **Objeto e nome viram texto** no `FObjectAndNameAsStringProxyArchive`. Sem ele, o `FName` iria como um número que só vale até fechar o jogo.

## O dono da partida

```cpp demo/unreal/Partida.h#cabecalho
#pragma once
#include "CoreMinimal.h"
#include "Engine/EngineBaseTypes.h"
#include "TimerManager.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "Tasks/Task.h"
#include "EstadoDaPartida.h"
#include "PartidaSalva.h"
#include "Partida.generated.h"

class AActor;
class UIdDeSave;
class UWorld;

UENUM(BlueprintType)
enum class EResultadoDoSave : uint8 { Gravou, NaoGravou, NaoAbriu, VersaoMaisNova };

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FResultadoDaPartida, EResultadoDoSave, Resultado);

/** A partida em andamento. Mora no Game Instance: é o único lugar que sobrevive à troca de fase. */
UCLASS()
class UPartida : public UGameInstanceSubsystem
{
    GENERATED_BODY()
public:
    static UPartida* De(const AActor& Ator);
    virtual void Initialize(FSubsystemCollectionBase& Colecao) override;
    virtual void Deinitialize() override;

    // Os quatro entram em uma fila só, e AoTerminar diz quando ela esvaziou.
    UFUNCTION(BlueprintCallable, Category = "Save") void Comecar(const FString& NomeDoSlot, FName PrimeiraFase);
    UFUNCTION(BlueprintCallable, Category = "Save") void Gravar();
    UFUNCTION(BlueprintCallable, Category = "Save") void Carregar(const FString& NomeDoSlot);
    UFUNCTION(BlueprintCallable, Category = "Save") void Apagar(const FString& NomeDoSlot);

    /** Chame no Event BeginPlay do Game Mode de toda fase: recria o que nasceu durante o jogo e põe o jogador no lugar. */
    UFUNCTION(BlueprintCallable, Category = "Save") void ChegarNaFase();

    /** Moedas, missões e o resto do Progresso: leia e escreva direto aqui. */
    UFUNCTION(BlueprintPure, Category = "Save") UPartidaSalva* GetPartida() const { return Atual; }

    /** Do mais novo para o mais velho. O primeiro é o do botão "Continuar". */
    UFUNCTION(BlueprintPure, Category = "Save") TArray<FResumoDoSlot> GetSlots() const { return Lista->Slots; }

    /** Gravou: o save e a lista estão no disco, e não falta nada. Os outros três são aviso para a tela. */
    UPROPERTY(BlueprintAssignable, Category = "Save") FResultadoDaPartida AoTerminar;

    // Para o UIdDeSave.
    bool Entrar(UIdDeSave& Quem);
    void Sair(UIdDeSave& Quem, bool bDestruido);
    FGuid IdDeQuemNasceu(const AActor& Ator);

private:
    void Andar();
    void Escrever(USaveGame* Objeto, const FString& Nome);
    void AoEscrever(const FString& Nome, const int32 Usuario, bool bDeuCerto);
    void AnotarNaLista(const FString& Nome);
    void Abrir(const FString& Nome);
    void Trocar(UPartidaSalva* Nova, const FString& Nome);
    void AoFalharAViagem(UWorld* Mundo, ETravelFailure::Type Motivo, const FString& Texto);
    void IrParaOFundo();
    void Fotografar();
    FAtorSalvo FotoDe(const UIdDeSave& Quem) const;
    void SeguirOChao();
    void Segurar(bool bSegura);
    bool TrocandoDePartida() const;

    UPROPERTY() TObjectPtr<UPartidaSalva> Atual;
    UPROPERTY() TObjectPtr<UPartidaSalva> Anterior; // volta a valer se a fase da nova não abrir
    UPROPERTY() TObjectPtr<UPartidaSalva> NaEspera; // o que o próximo Gravar da fila leva para o disco
    UPROPERTY() TObjectPtr<UListaDeSaves> Lista;
    TMap<FGuid, TWeakObjectPtr<UIdDeSave>> Vivos;
    TMap<FGuid, FTransform> ComChao;      // o último lugar firme de quem nasceu durante o jogo
    TMap<TWeakObjectPtr<const AActor>, FGuid> Recriados; // vale entre criar o ator e o BeginPlay dele
    TSet<FGuid> SemClasse;                // já avisou que não consegue criar
    TWeakObjectPtr<UWorld> MundoVelho;    // o mundo que estava aberto quando outra partida foi carregada
    FFilaDoDisco Fila;
    FTimerHandle Relogio;
    UE::Tasks::TTask<bool> Tarefa; // só com o arquivo da save-system
    FString Slot, SlotAnterior;
    bool bChegando = false;  // o jogador vai para o lugar salvo uma vez, ao carregar; andando de uma fase para outra, vale o Player Start
    bool bSegurando = false; // o corpo está parado, à espera do chão
};
```

```cpp demo/unreal/Partida.cpp#corpo
#include "Partida.h"
#include "Engine/Engine.h"
#include "Engine/GameInstance.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PawnMovementComponent.h"
#include "IdDeSave.h"
#include "Kismet/GameplayStatics.h"
#include "TimerManager.h"
#include "VersaoDaPartida.h"
#include "WorldPartition/WorldPartitionRuntimeCell.h"
#include "WorldPartition/WorldPartitionStreamingSource.h"
#include "WorldPartition/WorldPartitionSubsystem.h"

// Com o ArquivoDoSave.h da skill save-system nesta pasta, cada slot ganha soma, cópia do anterior e recusa de save mais novo.
#if __has_include("ArquivoDoSave.h")
#define PARTIDA_PROTEGIDA 1
#include "ArquivoDoSave.h"
#include "Async/Async.h"
#include "Misc/CoreDelegates.h"
#else
#define PARTIDA_PROTEGIDA 0
#endif

namespace
{
    constexpr int32 PrimeiroUsuario = 0;
    const TCHAR* ArquivoDaLista = TEXT("lista_de_saves");
    FName FaseDe(const UObject& Quem) { return FName(*UGameplayStatics::GetCurrentLevelName(&Quem, true)); }
    template <class T> T* NovoSave() { return Cast<T>(UGameplayStatics::CreateSaveGameObject(T::StaticClass())); }

    /** Em World Partition, a célula de um lugar distante ainda não chegou, e lá não há chão. */
    bool TemChao(const UWorld& Mundo, const FVector& Onde)
    {
        const UWorldPartitionSubsystem* Celulas = Mundo.GetSubsystem<UWorldPartitionSubsystem>();
        if (!Celulas || !Mundo.IsPartitionedWorld()) { return true; }
        FWorldPartitionStreamingQuerySource Aqui(Onde);
        Aqui.bSpatialQuery = true;
        Aqui.bUseGridLoadingRange = false;
        Aqui.Radius = 200.f; // cm: do meio do corpo até o chão, com folga
        return Celulas->IsStreamingCompleted(EWorldPartitionRuntimeCellState::Activated, {Aqui}, false);
    }

#if PARTIDA_PROTEGIDA
    /** Os slots da engine, para o FArquivoDoSave. */
    struct FDiscoDaPartida : public IDiscoDeSlots
    {
        virtual bool Existe(const FString& Nome) const override { return UGameplayStatics::DoesSaveGameExist(Nome, PrimeiroUsuario); }
        virtual bool Ler(const FString& Nome, TArray<uint8>& Bytes) const override { return UGameplayStatics::LoadDataFromSlot(Bytes, Nome, PrimeiroUsuario); }
        virtual bool Gravar(const FString& Nome, const TArray<uint8>& Bytes) override { return UGameplayStatics::SaveDataToSlot(Bytes, Nome, PrimeiroUsuario); }
    };

    // A lista tem versão própria: um jogo mais velho continua mostrando os slots, e só recusa na hora de abrir.
    int32 VersaoDe(const FString& Nome) { return Nome == ArquivoDaLista ? 1 : int32(FVersaoDaPartida::Atual); }

    bool GravarBytes(const FString& Nome, const TArray<uint8>& Bytes) { FDiscoDaPartida Disco; return FArquivoDoSave(Disco, Nome, VersaoDe(Nome)).Gravar(Bytes); }

    USaveGame* LerDoDisco(const FString& Nome, bool& bMaisNova)
    {
        FDiscoDaPartida Disco;
        const FSaveLido Lido = FArquivoDoSave(Disco, Nome, VersaoDe(Nome)).Ler();
        bMaisNova = Lido.Estado == EEstadoDoSave::VersaoNova;
        return Lido.Estado == EEstadoDoSave::Pronto ? UGameplayStatics::LoadGameFromMemory(Lido.Dados) : nullptr;
    }

    void ApagarDoDisco(const FString& Nome) { for (const FString& Parte : FArquivoDoSave::Partes(Nome)) { UGameplayStatics::DeleteGameInSlot(Parte, PrimeiroUsuario); } }
#else
    USaveGame* LerDoDisco(const FString& Nome, bool&) { return UGameplayStatics::DoesSaveGameExist(Nome, PrimeiroUsuario) ? UGameplayStatics::LoadGameFromSlot(Nome, PrimeiroUsuario) : nullptr; }
    void ApagarDoDisco(const FString& Nome) { UGameplayStatics::DeleteGameInSlot(Nome, PrimeiroUsuario); }
#endif
}

UPartida* UPartida::De(const AActor& Ator)
{
    const UGameInstance* Jogo = Ator.GetGameInstance<UGameInstance>();
    return Jogo ? Jogo->GetSubsystem<UPartida>() : nullptr;
}

void UPartida::Initialize(FSubsystemCollectionBase& Colecao)
{
    Super::Initialize(Colecao);
    Atual = NovoSave<UPartidaSalva>();
#if WITH_EDITOR
    Slot = TEXT("teste_do_editor"); // dar Play direto em uma fase também grava
#endif
    bool bMaisNova = false;
    Lista = Cast<UListaDeSaves>(LerDoDisco(ArquivoDaLista, bMaisNova));
    if (!Lista) { Lista = NovoSave<UListaDeSaves>(); }
    if (GEngine) { GEngine->OnTravelFailure().AddUObject(this, &UPartida::AoFalharAViagem); }
#if PARTIDA_PROTEGIDA
    FCoreDelegates::ApplicationWillEnterBackgroundDelegate.AddUObject(this, &UPartida::IrParaOFundo);
#endif
}

void UPartida::Deinitialize()
{
    if (GEngine) { GEngine->OnTravelFailure().RemoveAll(this); }
#if PARTIDA_PROTEGIDA
    FCoreDelegates::ApplicationWillEnterBackgroundDelegate.RemoveAll(this);
    if (Tarefa.IsValid()) { Tarefa.Wait(); }
#endif
    Super::Deinitialize();
}

void UPartida::Comecar(const FString& NomeDoSlot, FName PrimeiraFase) { Fila.Pedir(EPassoDoDisco::Comecar, NomeDoSlot, PrimeiraFase); Andar(); }
void UPartida::Carregar(const FString& NomeDoSlot) { Fila.Pedir(EPassoDoDisco::Carregar, NomeDoSlot); Andar(); }

void UPartida::Apagar(const FString& NomeDoSlot)
{
    if (NomeDoSlot == Slot) { Slot = FString(); } // um autosave não pode trazer de volta o que o jogador apagou
    Fila.Pedir(EPassoDoDisco::Apagar, NomeDoSlot);
    Andar();
}

void UPartida::Gravar()
{
    if (Slot.IsEmpty() || TrocandoDePartida() || Fila.VaiTrocar())
    {
        UE_LOG(LogTemp, Warning, TEXT("Partida: nada foi gravado. %s"), Slot.IsEmpty() ? TEXT("Nenhum slot aberto: passe por Comecar ou Carregar.") : TEXT("Outra partida está abrindo."));
        AoTerminar.Broadcast(EResultadoDoSave::NaoGravou);
        return;
    }
    Fotografar();
    // Com o disco ocupado, este pedido espera, e o jogo continua. A cópia guarda tudo do mesmo instante: sem ela, iriam as moedas de depois com o baú ainda cheio.
    NaEspera = Fila.Ocupada() ? DuplicateObject<UPartidaSalva>(Atual, this) : Atual.Get();
    Fila.Pedir(EPassoDoDisco::Gravar, Slot);
    Andar();
}

void UPartida::Andar()
{
    while (Fila.Comecar())
    {
        const FPassoDoDisco P = Fila.Agora;
        if (P.Qual == EPassoDoDisco::Gravar) { Escrever(NaEspera, P.Slot); return; } // segue em AoEscrever
        if (P.Qual == EPassoDoDisco::Lista) { Escrever(Lista, ArquivoDaLista); return; }
        if (P.Qual == EPassoDoDisco::Apagar) { ApagarDoDisco(P.Slot); UListaDeSaves::Esquecer(Lista->Slots, P.Slot); Fila.Pedir(EPassoDoDisco::Lista); }
        if (P.Qual == EPassoDoDisco::Comecar) { UPartidaSalva* Nova = NovoSave<UPartidaSalva>(); Nova->Jogador.Fase = P.Fase; Trocar(Nova, P.Slot); }
        if (P.Qual == EPassoDoDisco::Carregar) { Abrir(P.Slot); }
        Fila.Terminar(true);
    }
    bool bTudoCerto = false;
    if (Fila.Acabou(bTudoCerto)) { AoTerminar.Broadcast(bTudoCerto ? EResultadoDoSave::Gravou : EResultadoDoSave::NaoGravou); }
}

#if PARTIDA_PROTEGIDA
void UPartida::Escrever(USaveGame* Objeto, const FString& Nome)
{
    TArray<uint8> Bytes;
    if (!UGameplayStatics::SaveGameToMemory(Objeto, Bytes)) { AoEscrever(Nome, PrimeiroUsuario, false); return; }
    // Os objetos do jogo só podem ser lidos na thread do jogo. O disco, que é a parte lenta, fica para a outra.
    Tarefa = UE::Tasks::Launch(UE_SOURCE_LOCATION, [Quem = TWeakObjectPtr<UPartida>(this), Nome, Bytes]()
    {
        const bool bDeuCerto = GravarBytes(Nome, Bytes);
        Async(EAsyncExecution::TaskGraphMainTick, [Quem, Nome, bDeuCerto]() { if (UPartida* Viva = Quem.Get()) { Viva->AoEscrever(Nome, PrimeiroUsuario, bDeuCerto); } });
        return bDeuCerto;
    });
}

// No celular, o sistema pode encerrar o jogo que está no fundo sem avisar. Esta é a última chance: grava sem fila e termina antes de voltar.
void UPartida::IrParaOFundo()
{
    if (Slot.IsEmpty() || TrocandoDePartida() || Fila.VaiTrocar()) { return; }
    if (Tarefa.IsValid()) { Tarefa.Wait(); } // duas gravações ao mesmo tempo escolheriam o mesmo arquivo
    Fotografar();
    NaEspera = DuplicateObject<UPartidaSalva>(Atual, this); // se há um pedido na fila, ele passa a levar esta
    TArray<uint8> Bytes;
    if (!UGameplayStatics::SaveGameToMemory(Atual, Bytes) || !GravarBytes(Slot, Bytes)) { AoTerminar.Broadcast(EResultadoDoSave::NaoGravou); return; }
    AnotarNaLista(Slot);
    if (UGameplayStatics::SaveGameToMemory(Lista, Bytes)) { GravarBytes(ArquivoDaLista, Bytes); }
}
#else
void UPartida::Escrever(USaveGame* Objeto, const FString& Nome)
{
    FAsyncSaveGameToSlotDelegate Depois;
    Depois.BindUObject(this, &UPartida::AoEscrever);
    UGameplayStatics::AsyncSaveGameToSlot(Objeto, Nome, PrimeiroUsuario, Depois);
}
#endif

void UPartida::AoEscrever(const FString& Nome, const int32 Usuario, bool bDeuCerto)
{
    if (bDeuCerto && Fila.Agora.Qual == EPassoDoDisco::Gravar) { AnotarNaLista(Nome); Fila.Pedir(EPassoDoDisco::Lista); }
    Fila.Terminar(bDeuCerto);
    Andar();
}

void UPartida::AnotarNaLista(const FString& Nome)
{
    FResumoDoSlot Linha;
    Linha.Slot = Nome;
    Linha.Fase = Atual->Jogador.Fase;
    Linha.Quando = FDateTime::UtcNow();
    UListaDeSaves::Anotar(Lista->Slots, Linha);
}

void UPartida::Abrir(const FString& Nome)
{
    bool bMaisNova = false;
    UPartidaSalva* Nova = Cast<UPartidaSalva>(LerDoDisco(Nome, bMaisNova));
    bMaisNova = bMaisNova || (Nova && Nova->Versao > FVersaoDaPartida::Atual);
    if (!Nova || bMaisNova) { AoTerminar.Broadcast(bMaisNova ? EResultadoDoSave::VersaoMaisNova : EResultadoDoSave::NaoAbriu); return; } // a partida em andamento continua
    Nova->Progresso.Converter(Nova->Versao);
    Trocar(Nova, Nome);
}

void UPartida::Trocar(UPartidaSalva* Nova, const FString& Nome)
{
    if (!TrocandoDePartida()) { Anterior = Atual; SlotAnterior = Slot; }
    Atual = Nova;
    Slot = Nome;
    bChegando = true;
    MundoVelho = GetWorld(); // ao fechar, a fase velha não pode gravar o estado dela na partida que acabou de abrir
    UGameplayStatics::OpenLevel(this, Nova->Jogador.Fase);
}

bool UPartida::TrocandoDePartida() const { return MundoVelho.IsValid() && GetWorld() == MundoVelho.Get(); }

// A fase não abriu, por nome errado ou por estar fora do jogo empacotado. O mundo de antes continua, e a partida dele também.
void UPartida::AoFalharAViagem(UWorld* Mundo, ETravelFailure::Type Motivo, const FString& Texto)
{
    if (!TrocandoDePartida()) { return; }
    UE_LOG(LogTemp, Error, TEXT("Partida: a fase \"%s\" do slot \"%s\" não abriu. %s"), *Atual->Jogador.Fase.ToString(), *Slot, *Texto);
    Atual = Anterior;
    Slot = SlotAnterior;
    MundoVelho = nullptr;
    bChegando = false;
    AoTerminar.Broadcast(EResultadoDoSave::NaoAbriu);
}

void UPartida::Fotografar()
{
    for (const auto& Par : Vivos) { if (const UIdDeSave* Quem = Par.Value.Get()) { Atual->Estado.Guardar(FaseDe(*Quem->GetOwner()), Par.Key, FotoDe(*Quem)); } }
    Atual->Versao = FVersaoDaPartida::Atual;
    const APawn* Corpo = UGameplayStatics::GetPlayerPawn(this, 0);
    if (!Corpo) { return; } // no menu e na saída do jogo não há corpo: vale o último lugar conhecido
    const UPawnMovementComponent* Pernas = Corpo->GetMovementComponent();
    Atual->Jogador.Anotar(FaseDe(*this), Corpo->GetActorTransform(), !Pernas || !Pernas->IsFalling());
}

// Quem ficou sem chão já pode ter caído um pouco. Vale o último lugar firme: no de agora, ele voltaria enterrado.
FAtorSalvo UPartida::FotoDe(const UIdDeSave& Quem) const
{
    FAtorSalvo Foto = Quem.Fotografar();
    if (Quem.NasceuNoJogo() && !TemChao(*GetWorld(), Foto.Lugar.GetLocation())) { if (const FTransform* Firme = ComChao.Find(Quem.GetId())) { Foto.Lugar = *Firme; } }
    return Foto;
}

void UPartida::ChegarNaFase()
{
    UWorld* Mundo = GetWorld();
    const FLugarDoJogador& Volta = Atual->Jogador;
    APawn* Corpo = UGameplayStatics::GetPlayerPawn(this, 0);
    bSegurando = false;
    if (bChegando && Corpo && Volta.bSeguro && Volta.Fase == FaseDe(*this))
    {
        Corpo->TeleportTo(Volta.Lugar.GetLocation(), Volta.Lugar.Rotator());
        if (!TemChao(*Mundo, Volta.Lugar.GetLocation())) { Segurar(true); }
    }
    bChegando = false;
    Anterior = nullptr;
    SemClasse.Empty();
    ComChao.Empty();
    SeguirOChao();
    Mundo->GetTimerManager().ClearTimer(Relogio);
    if (Mundo->IsPartitionedWorld()) { Mundo->GetTimerManager().SetTimer(Relogio, this, &UPartida::SeguirOChao, 0.25f, true); }
}

// Quem nasceu durante o jogo mora no nível que nunca sai da memória, e o chão dele sai. Em World Partition, o item cairia sem parar, seria destruído lá embaixo e sumiria do save.
// Então ele acompanha o chão: guardado quando a célula sai, criado de novo quando ela chega. O corpo do jogador só espera.
void UPartida::SeguirOChao()
{
    UWorld* Mundo = GetWorld();
    if (!Mundo || TrocandoDePartida()) { return; }
    if (bSegurando) { const APawn* Corpo = UGameplayStatics::GetPlayerPawn(this, 0); Segurar(Corpo && !TemChao(*Mundo, Corpo->GetActorLocation())); }
    const FName Fase = FaseDe(*this);
    TArray<UIdDeSave*> SemChao;
    for (const auto& Par : Vivos)
    {
        UIdDeSave* Quem = Par.Value.Get();
        if (!Quem || !Quem->NasceuNoJogo()) { continue; }
        const FTransform Onde = Quem->GetOwner()->GetActorTransform();
        if (TemChao(*Mundo, Onde.GetLocation())) { ComChao.Add(Par.Key, Onde); } else { SemChao.Add(Quem); }
    }
    for (UIdDeSave* Quem : SemChao)
    {
        Atual->Estado.Guardar(Fase, Quem->GetId(), FotoDe(*Quem));
        Vivos.Remove(Quem->GetId()); // antes de destruir: Sair entenderia que o item foi gasto
        Quem->GetOwner()->Destroy();
    }
    for (const FGuid& Id : Atual->Estado.ParaCriar(Fase))
    {
        if (Vivos.FindRef(Id).IsValid() || SemClasse.Contains(Id)) { continue; }
        const FAtorSalvo Salvo = *Atual->Estado.Achar(Fase, Id); // cópia: o ator que nasce mexe no mapa
        if (!TemChao(*Mundo, Salvo.Lugar.GetLocation())) { continue; }
        UClass* Classe = Salvo.Classe.TryLoadClass<AActor>();
        AActor* Ator = Classe ? Mundo->SpawnActorDeferred<AActor>(Classe, Salvo.Lugar, nullptr, nullptr, ESpawnActorCollisionHandlingMethod::AlwaysSpawn) : nullptr;
        if (!Ator) { SemClasse.Add(Id); UE_LOG(LogTemp, Error, TEXT("Um ator salvo não pôde ser criado: a classe mudou de nome ou foi apagada.")); continue; }
        Recriados.Add(Ator, Id);
        Ator->FinishSpawning(Salvo.Lugar);
    }
}

void UPartida::Segurar(bool bSegura)
{
    const APawn* Corpo = UGameplayStatics::GetPlayerPawn(this, 0);
    if (UPawnMovementComponent* Pernas = Corpo ? Corpo->GetMovementComponent() : nullptr) { Pernas->SetComponentTickEnabled(!bSegura); }
    bSegurando = bSegura;
}

bool UPartida::Entrar(UIdDeSave& Quem)
{
    TWeakObjectPtr<UIdDeSave>& Vaga = Vivos.FindOrAdd(Quem.GetId());
    if (Vaga.IsValid()) { return Vaga.Get() == &Quem; }
    Vaga = &Quem;
    if (const FAtorSalvo* Salvo = Atual->Estado.Achar(FaseDe(*Quem.GetOwner()), Quem.GetId())) { Quem.Aplicar(*Salvo); }
    return true;
}

void UPartida::Sair(UIdDeSave& Quem, bool bDestruido)
{
    if (Vivos.FindRef(Quem.GetId()).Get() != &Quem) { return; }
    Vivos.Remove(Quem.GetId());
    if (Quem.GetWorld() == MundoVelho.Get()) { return; }
    const FName Fase = FaseDe(*Quem.GetOwner());
    if (bDestruido) { Atual->Estado.Sumiu(Fase, Quem.GetId(), Quem.NasceuNoJogo()); }
    else { Atual->Estado.Guardar(Fase, Quem.GetId(), Quem.Fotografar()); }
}

FGuid UPartida::IdDeQuemNasceu(const AActor& Ator)
{
    const FGuid Guardado = Recriados.FindRef(&Ator);
    Recriados.Remove(&Ator);
    return Guardado.IsValid() ? Guardado : FGuid::NewGuid();
}
```

## Um ator que lembra

```cpp demo/unreal/BauQueLembra.h#cabecalho
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "VersaoDaPartida.h"
#include "BauQueLembra.generated.h"

class UIdDeSave;

UCLASS()
class ABauQueLembra : public AActor
{
    GENERATED_BODY()
public:
    ABauQueLembra();
    virtual void Serialize(FArchive& Ar) override;

    UFUNCTION(BlueprintCallable, Category = "Bau") int32 Abrir();

    /** Leva o que foi lido até o jeito de hoje. Só conta. */
    static int32 MoedasDeHoje(int32 Lidas, int32 Versao) { return Versao < FVersaoDaPartida::MoedasSoltas ? Lidas * 10 : Lidas; }

protected:
    virtual void BeginPlay() override;
    /** Desenhe a tampa no Blueprint filho. Roda ao abrir e ao voltar para a fase. */
    UFUNCTION(BlueprintImplementableEvent, Category = "Bau") void MostrarTampa(bool bAberta);

    UPROPERTY(EditAnywhere, SaveGame, Category = "Bau") int32 Moedas = 30;
    UPROPERTY(SaveGame) bool bAberto = false;

private:
    UPROPERTY(VisibleAnywhere, Category = "Save") TObjectPtr<UIdDeSave> Id;
};
```

```cpp demo/unreal/BauQueLembra.cpp#corpo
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
```

O `Serialize` só existe aqui por causa da troca de sacos para moedas. Ator sem conversão nenhuma não precisa dele: marque os campos e ponha o componente.

## No editor

1. **Em C++:** o ator cria o `UIdDeSave` no construtor, como o baú. **No Blueprint:** *Add Component > Id De Save* e, em cada variável que precisa voltar, abra *Advanced* nos detalhes e ligue *SaveGame*.
2. Ligue *Guardar Lugar* em caixa, veículo e tudo que o jogador empurra. A peça precisa ser *Movable*.
3. Não precisa mexer nas fases que já existem. No editor, o componente lê o GUID na hora; no jogo empacotado, ele foi copiado no cozimento.
4. No *Event BeginPlay* do *Game Mode*, chame *Partida > Chegar Na Fase*. Logo depois, leia *Get Partida > Progresso* e entregue vida, moedas e itens ao jogador.
5. No mapa do menu, deixe *Default Pawn Class* em *None* no *Game Mode*: sem corpo, a partida sabe que não está em uma fase. Ponha um botão por slot, com *Comecar* ou *Carregar*. O *Continuar* usa o primeiro de *Get Slots*. Ligue *Ao Terminar* no aviso da tela: gravação que falhou, save que não abriu e fase que não existe passam por ele.
6. No checkpoint, chame *Gravar*. Em *Salvar e sair*, chame *Gravar* e espere *Ao Terminar*. Ele dispara uma vez, quando o save e a lista de slots estão no disco e não falta nada. *Gravou*: feche. *NaoGravou*: pergunte antes de fechar. Quem fecha a janela antes do aviso perde o que está na fila, e o save novo pode ficar no disco sem aparecer no menu.
7. *Play* direto em uma fase, sem passar pelo menu, grava no slot `teste_do_editor`. Para abrir esse save, entre pelo menu: ele aparece na lista. No jogo empacotado, sem slot, *Gravar* avisa *NaoGravou*.

No jogador, não ponha o `UIdDeSave`: quem cria o corpo dele é o *Game Mode*, e ele seria criado duas vezes. A partida já guarda o lugar, e só com o pé no chão: quem grava no meio de um pulo volta ao último lugar firme. Vida, moedas e itens vão em `FProgresso`, no `PartidaSalva.h`: troque os campos pelos do seu jogo e escreva neles quando mudarem. Os valores de quem começa entram em `UPartida::Andar`, no passo `Comecar`, e não no valor inicial do campo.

## Junto com a save-system

O código acima usa a gravação da engine como ela é: sem soma, sem cópia do anterior e sem gravar quando o celular manda o jogo para o fundo. Para publicar, copie **só o `ArquivoDoSave.h`** da `save-system` para esta mesma pasta e compile de novo. O `Partida.cpp` vê o arquivo e passa a usá-lo, sem troca nenhuma no código:

- Cada slot vira dois arquivos, `um_a` e `um_b`, e a lista também. Um estragado, vale o outro.
- Save de um jogo mais novo dá *VersaoMaisNova* e nunca é gravado por cima. O número que decide é o da `FVersaoDaPartida`.
- Quando o sistema manda o jogo para o fundo, ele grava antes de responder.

Três cuidados:

- **Decida antes de publicar.** O save gravado sem o `ArquivoDoSave.h` tem outro nome e outro formato, e não abre depois.
- **Projeto que já estava compilado** não percebe o arquivo novo. Salve o `Partida.cpp` de novo ou use *Rebuild*.
- **Não copie o `SaveDoJogo` junto.** Ele é outro dono, com outro save. O que ele guardaria (moedas, fases vencidas) vai em `FProgresso`.

## World Partition

- **A célula que sai chama `EndPlay` com `RemovedFromWorld`**, e a que volta chama `BeginPlay` de novo. É por isso que o componente recolhe e devolve ali, e não só ao gravar.
- **Ator que precisa valer longe do jogador** (relógio da cidade, chefe que anda pelo mapa) fica com *Is Spatially Loaded* desligado, ou o estado dele mora em `FProgresso`. Quem está fora da memória não evolui.
- **Referência entre atores salvos** junta as células dos dois. Guarde o `FGuid` do outro.
- **O corpo chega antes do chão** quando o save é longe do Player Start. O `ChegarNaFase` para o movimento dele e devolve quando `IsStreamingCompleted` diz que a célula está ativa. Para parar a tela inteira em vez disso, a documentação tem duas chaves, e só a do jogador não basta: *Block on Slow Streaming*, em *World Settings > World Partition Setup > Runtime Partitions*, que vem desligada, e *Streaming Source Should Block On Slow Streaming*, no *Player Controller*.
- **O item largado acompanha o chão.** Criado sem `Owner`, com `GetWorld()->SpawnActor<AActor>(ClasseDoItem, Lugar)`, ele nasce no nível que nunca sai da memória, e cairia quando a célula saísse de baixo dele. A partida confere quatro vezes por segundo: guarda e tira o item que ficou sem chão, e cria de novo quando a célula volta. Criado com `Owner`, ele nasce no nível do dono, sai com ele e volta do mesmo jeito.
- **Caixa, veículo e inimigo que vieram na fase** saem da memória com a célula em que você os pôs, e não com a que está embaixo deles. Longe do lugar de origem, ou com *Is Spatially Loaded* desligado, eles podem ficar sem chão e cair, e a partida não segura esses. O que anda longe, crie durante o jogo: um ator gerador na fase, com o `UIdDeSave` e um campo `bJaCriou` marcado `SaveGame`, cria uma vez só, e dali em diante vale a regra do item largado. É prática da área, sem teste aqui.
- **Sem World Partition, em sub-nível que você mesmo carrega,** não há essa conferência. Largue o item sem `Owner`, e só em chão que não sai.

## Conferir no editor

- `PartidaTestes.cpp`, no mesmo módulo, aparece no *Session Frontend* como `Forja.Partida`.
- Mova um baú, salve a fase e selecione: a categoria *Save* mostra um *Id*. Duplique, salve, e o da cópia é outro.
- Em um jogo de teste com 200 atores e o componente, `stat unit` no quadro do *Gravar*: a linha *Game* não pode passar do quadro que você tem. Se passar, tire o componente de quem não muda.
- `wp.Runtime.ToggleDrawRuntimeHash2D` desenha as células. Ande até a do baú aberto apagar, e volte.
- *Output Log*, filtro `LogTemp`: nenhuma linha de "sem identificador" nem "tem o identificador de outro ator".

## Só na Unreal

- **`USTRUCT` e `UCLASS` não podem ter o mesmo nome sem a letra.** `FPartidaSalva` e `UPartidaSalva` brigam no Unreal Header Tool, mesmo em arquivos diferentes.
- **`FGuid` como chave de mapa** funciona em `UPROPERTY`. Uma `USTRUCT` sua, só com `GetTypeHash` e `operator==`.
- **Quem destrói atores em massa** (limpeza de fase, troca de estação) passa por `EndPlay` com `Destroyed`, e o save entende que o jogador fez aquilo. Tire o componente antes, ou use streaming.
- **Servidor dedicado** cria o subsistema também. Em co-op, só o servidor chama *Gravar*, e o cliente recebe o estado por replicação.
