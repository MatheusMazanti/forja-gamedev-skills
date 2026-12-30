# Unreal: o código da partida

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9. Todos os nomes usados existem na 5.9; em uma 5.x mais velha, o compilador diz o que falta.

| Arquivo | O que faz |
|---|---|
| `EstadoDaPartida.h` | o que se guarda de cada ator, e as regras: quem sumiu não volta, quem nasceu no jogo é criado de novo |
| `VersaoDaPartida.h`, `.cpp` | o custom version do que os atores gravam |
| `PartidaSalva.h` | o objeto que vai para o slot, e a lista de slots |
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

/** Uma gravação por vez. A engine não garante a ordem de duas gravações assíncronas: a foto velha poderia chegar por último e ficar. */
struct FFilaDeGravacao
{
    /** Devolve true quando é para gravar já. Se há uma em curso, guarda o pedido. */
    bool Pedir() { if (bEmCurso) { bDeNovo = true; return false; } bEmCurso = true; return true; }
    /** A gravação acabou. Devolve true quando alguém pediu outra no meio. */
    bool Terminar() { bEmCurso = false; const bool bOutra = bDeNovo; bDeNovo = false; return bOutra; }

private:
    bool bEmCurso = false, bDeNovo = false;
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
#include "PartidaSalva.generated.h"

/** Um arquivo de save. Acrescente aqui o que não pertence a nenhum ator: missões, moedas, escolhas. */
UCLASS()
class UPartidaSalva : public USaveGame
{
    GENERATED_BODY()
public:
    UPROPERTY() int32 Versao = 0;
    UPROPERTY() FName Fase;
    UPROPERTY() bool bTemJogador = false;
    UPROPERTY() FTransform Jogador;
    UPROPERTY() FEstadoDaPartida Estado;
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

    const FGuid& GetId() const { return Id; }
    bool NasceuNoJogo() const { return bNasceuNoJogo; }
    FAtorSalvo Fotografar() const;
    void Aplicar(const FAtorSalvo& Foto);

    virtual void BeginPlay() override;
    virtual void EndPlay(const EEndPlayReason::Type Motivo) override;
#if WITH_EDITOR
    virtual void PreSave(FObjectPreSaveContext Contexto) override;
#endif

private:
    UPROPERTY(VisibleAnywhere, Category = "Save") FGuid Id;
    bool bNasceuNoJogo = false;
};
```

```cpp demo/unreal/IdDeSave.cpp#corpo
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
#if WITH_EDITOR
    if (GetOwner()->bNetStartup) { Id = GuidDoEditor(*GetOwner()); } // a fase pode não ter sido salva depois de ganhar o componente
#endif
    if (!Id.IsValid())
    {
        if (GetOwner()->bNetStartup) { UE_LOG(LogTemp, Error, TEXT("%s está na fase sem identificador, e não será salvo."), *GetOwner()->GetName()); return; }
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
```

- **A engine lê e grava os campos sozinha.** `Ator->Serialize` percorre os `UPROPERTY`, e `ArIsSaveGame` faz ela pular os que não têm a marca. Campo novo não pede código nenhum.
- **Objeto e nome viram texto** no `FObjectAndNameAsStringProxyArchive`. Sem ele, o `FName` iria como um número que só vale até fechar o jogo.

## O dono da partida

```cpp demo/unreal/Partida.h#cabecalho
#pragma once
#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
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

    UFUNCTION(BlueprintCallable, Category = "Save") void Comecar(const FString& NomeDoSlot, FName PrimeiraFase);
    UFUNCTION(BlueprintCallable, Category = "Save") void Gravar();
    UFUNCTION(BlueprintCallable, Category = "Save") void Carregar(const FString& NomeDoSlot);
    /** Abre a fase da partida que já está na memória. Carregar chama sozinho. */
    UFUNCTION(BlueprintCallable, Category = "Save") void Continuar();
    UFUNCTION(BlueprintCallable, Category = "Save") void Apagar(const FString& NomeDoSlot);

    /** Chame no Event BeginPlay do Game Mode de toda fase: recria o que nasceu durante o jogo e põe o jogador no lugar. */
    UFUNCTION(BlueprintCallable, Category = "Save") void ChegarNaFase();

    /** Do mais novo para o mais velho. O primeiro é o do botão "Continuar". */
    UFUNCTION(BlueprintPure, Category = "Save") TArray<FResumoDoSlot> GetSlots() const { return Lista->Slots; }

    UPROPERTY(BlueprintAssignable, Category = "Save") FResultadoDaPartida AoTerminar;

    /** Passa para a partida o estado de todos os atores vivos e do jogador. */
    void Fotografar();
    /** Troca a partida em andamento. O arquivo pode vir de outro lugar: veja "Junto com a save-system". */
    void Usar(UPartidaSalva* Outra) { Atual = Outra; bChegando = true; }

    // Para o UIdDeSave.
    bool Entrar(UIdDeSave& Quem);
    void Sair(UIdDeSave& Quem, bool bDestruido);
    FGuid IdDeQuemNasceu(const AActor& Ator);

private:
    void AoGravar(const FString& NomeDoSlot, const int32 Usuario, bool bDeuCerto);
    void AoCarregar(const FString& NomeDoSlot, const int32 Usuario, USaveGame* Lido);
    bool TrocandoDePartida() const;

    UPROPERTY() TObjectPtr<UPartidaSalva> Atual;
    UPROPERTY() TObjectPtr<UListaDeSaves> Lista;
    TMap<FGuid, TWeakObjectPtr<UIdDeSave>> Vivos;
    TMap<const AActor*, FGuid> Recriados; // só a chave: vale entre criar o ator e o BeginPlay dele
    TWeakObjectPtr<UWorld> MundoVelho;    // o mundo que estava aberto quando outra partida foi carregada
    FFilaDeGravacao Fila;
    FResumoDoSlot EmCurso; // o da gravação que ainda não terminou
    FString Slot;
    bool bChegando = false; // o jogador vai para o lugar salvo uma vez, ao carregar; andando de uma fase para outra, vale o Player Start
};
```

```cpp demo/unreal/Partida.cpp#corpo
#include "Partida.h"
#include "Engine/GameInstance.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "IdDeSave.h"
#include "Kismet/GameplayStatics.h"
#include "VersaoDaPartida.h"

namespace
{
    constexpr int32 PrimeiroUsuario = 0;
    const TCHAR* ArquivoDaLista = TEXT("lista_de_saves");
    FName FaseDe(const UObject& Quem) { return FName(*UGameplayStatics::GetCurrentLevelName(&Quem, true)); }
    template <class T> T* NovoSave() { return Cast<T>(UGameplayStatics::CreateSaveGameObject(T::StaticClass())); }
}

UPartida* UPartida::De(const AActor& Ator)
{
    const UGameInstance* Jogo = Ator.GetGameInstance<UGameInstance>();
    return Jogo ? Jogo->GetSubsystem<UPartida>() : nullptr;
}

void UPartida::Initialize(FSubsystemCollectionBase& Colecao)
{
    Super::Initialize(Colecao);
    Atual = NovoSave<UPartidaSalva>(); // dar Play direto em uma fase também funciona
    if (UGameplayStatics::DoesSaveGameExist(ArquivoDaLista, PrimeiroUsuario)) { Lista = Cast<UListaDeSaves>(UGameplayStatics::LoadGameFromSlot(ArquivoDaLista, PrimeiroUsuario)); }
    if (!Lista) { Lista = NovoSave<UListaDeSaves>(); }
}

void UPartida::Comecar(const FString& NomeDoSlot, FName PrimeiraFase)
{
    Atual = NovoSave<UPartidaSalva>();
    Atual->Fase = PrimeiraFase;
    Slot = NomeDoSlot;
    Continuar();
}

void UPartida::Continuar()
{
    MundoVelho = GetWorld(); // ao fechar, a fase velha não pode gravar o estado dela na partida que acabou de abrir
    UGameplayStatics::OpenLevel(this, Atual->Fase);
}

bool UPartida::TrocandoDePartida() const { return MundoVelho.IsValid() && GetWorld() == MundoVelho.Get(); }

void UPartida::Fotografar()
{
    if (TrocandoDePartida()) { return; }
    for (const auto& Par : Vivos) { if (const UIdDeSave* Quem = Par.Value.Get()) { Atual->Estado.Guardar(FaseDe(*Quem->GetOwner()), Par.Key, Quem->Fotografar()); } }
    Atual->Versao = FVersaoDaPartida::Atual;
    const APawn* Corpo = UGameplayStatics::GetPlayerPawn(this, 0);
    if (!Corpo) { return; } // no menu e na saída do jogo não há corpo: vale o último lugar conhecido
    Atual->Fase = FaseDe(*this);
    Atual->bTemJogador = true;
    Atual->Jogador = Corpo->GetActorTransform();
}

void UPartida::Gravar()
{
    if (Slot.IsEmpty() || TrocandoDePartida() || !Fila.Pedir()) { return; }
    Fotografar();
    EmCurso.Slot = Slot;
    EmCurso.Fase = Atual->Fase;
    FAsyncSaveGameToSlotDelegate Depois;
    Depois.BindUObject(this, &UPartida::AoGravar);
    UGameplayStatics::AsyncSaveGameToSlot(Atual, Slot, PrimeiroUsuario, Depois);
}

void UPartida::AoGravar(const FString& NomeDoSlot, const int32 Usuario, bool bDeuCerto)
{
    const bool bPediramOutra = Fila.Terminar();
    if (bDeuCerto)
    {
        EmCurso.Quando = FDateTime::UtcNow();
        UListaDeSaves::Anotar(Lista->Slots, EmCurso);
        UGameplayStatics::AsyncSaveGameToSlot(Lista, ArquivoDaLista, Usuario);
    }
    AoTerminar.Broadcast(bDeuCerto ? EResultadoDoSave::Gravou : EResultadoDoSave::NaoGravou);
    if (bPediramOutra) { Gravar(); }
}

void UPartida::Carregar(const FString& NomeDoSlot)
{
    FAsyncLoadGameFromSlotDelegate Depois;
    Depois.BindUObject(this, &UPartida::AoCarregar);
    UGameplayStatics::AsyncLoadGameFromSlot(NomeDoSlot, PrimeiroUsuario, Depois);
}

void UPartida::AoCarregar(const FString& NomeDoSlot, const int32 Usuario, USaveGame* Lido)
{
    UPartidaSalva* Nova = Cast<UPartidaSalva>(Lido);
    if (!Nova) { AoTerminar.Broadcast(EResultadoDoSave::NaoAbriu); return; }
    if (Nova->Versao > FVersaoDaPartida::Atual) { AoTerminar.Broadcast(EResultadoDoSave::VersaoMaisNova); return; } // a partida em andamento continua, e o slot não vira o dela
    Usar(Nova);
    Slot = NomeDoSlot;
    Continuar();
}

void UPartida::Apagar(const FString& NomeDoSlot)
{
    UGameplayStatics::DeleteGameInSlot(NomeDoSlot, PrimeiroUsuario);
    UListaDeSaves::Esquecer(Lista->Slots, NomeDoSlot);
    UGameplayStatics::AsyncSaveGameToSlot(Lista, ArquivoDaLista, PrimeiroUsuario);
}

void UPartida::ChegarNaFase()
{
    const FName Fase = FaseDe(*this);
    for (const FGuid& Id : Atual->Estado.ParaCriar(Fase))
    {
        if (Vivos.FindRef(Id).IsValid()) { continue; }
        const FAtorSalvo Salvo = *Atual->Estado.Achar(Fase, Id); // cópia: o ator que nasce mexe no mapa
        UClass* Classe = Salvo.Classe.TryLoadClass<AActor>();
        AActor* Ator = Classe ? GetWorld()->SpawnActorDeferred<AActor>(Classe, Salvo.Lugar, nullptr, nullptr, ESpawnActorCollisionHandlingMethod::AlwaysSpawn) : nullptr;
        if (!Ator) { UE_LOG(LogTemp, Error, TEXT("Um ator salvo não pôde ser criado: a classe mudou de nome ou foi apagada.")); continue; }
        Recriados.Add(Ator, Id);
        Ator->FinishSpawning(Salvo.Lugar);
    }
    APawn* Corpo = UGameplayStatics::GetPlayerPawn(this, 0);
    if (bChegando && Corpo && Atual->bTemJogador && Atual->Fase == Fase) { Corpo->TeleportTo(Atual->Jogador.GetLocation(), Atual->Jogador.Rotator()); }
    bChegando = false;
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
4. No *Event BeginPlay* do *Game Mode*, chame *Partida > Chegar Na Fase*.
5. No mapa do menu, deixe *Default Pawn Class* em *None* no *Game Mode*: sem corpo, a partida sabe que não está em uma fase. Ponha um botão por slot, com *Comecar* ou *Carregar*. O *Continuar* usa o primeiro de *Get Slots*. Ligue *Ao Terminar* no aviso da tela, para gravação que falhou e para save que não abriu.
6. No checkpoint, chame *Gravar*. Em *Salvar e sair*, chame *Gravar* e feche só quando *Ao Terminar* disparar.

No jogador, não ponha o `UIdDeSave`: quem cria o corpo dele é o *Game Mode*, e ele seria criado duas vezes. A partida já guarda o lugar, e o resto (vida, moedas, itens) vai em `UPartidaSalva`.

## Junto com a save-system

O código acima usa a gravação da engine como ela é: sem soma, sem cópia do anterior e sem chance de gravar quando o celular manda o jogo para o fundo. Para publicar, ponha a partida dentro do arquivo da `save-system`. São poucas trocas. O resultado compila junto; no editor, não foi executado aqui:

```cpp
// DadosDoSave.h: a classe passa a carregar também as fases
#include "PartidaSalva.h"
class UDadosDoSave : public UPartidaSalva

// SaveDoJogo.cpp, com #include "Partida.h" e #include "Engine/GameInstance.h", na linha depois do Super de Initialize
Colecao.InitializeDependency<UPartida>();

// SaveDoJogo.cpp, no fim de Initialize
GetGameInstance()->GetSubsystem<UPartida>()->Usar(Dados);

// SaveDoJogo.cpp, antes de cada SaveGameToMemory (são dois)
GetGameInstance()->GetSubsystem<UPartida>()->Fotografar();

// no jogo: MarcarAlterado() e GravarAgora() no lugar de UPartida::Gravar(), e UPartida::Continuar() no menu, no lugar de Carregar()
```

Subiu a `FVersaoDaPartida`? Acrescente também um degrau de corpo vazio na migração da `save-system`: é ele que faz uma versão antiga do jogo recusar o arquivo.

Um save só, sem menu de slots, fica pronto assim. Para vários, o nome passado ao `FArquivoDoSave` vem do slot escolhido, e a lista de `UListaDeSaves` continua valendo.

## World Partition

- **A célula que sai chama `EndPlay` com `RemovedFromWorld`**, e a que volta chama `BeginPlay` de novo. É por isso que o componente recolhe e devolve ali, e não só ao gravar.
- **Ator que precisa valer longe do jogador** (relógio da cidade, chefe que anda pelo mapa) fica com *Is Spatially Loaded* desligado, ou o estado dele mora em `UPartidaSalva`. Quem está fora da memória não evolui.
- **Referência entre atores salvos** junta as células dos dois. Guarde o `FGuid` do outro.
- **Ao carregar longe do Player Start**, o corpo chega antes do chão. No *Player Controller*, *Streaming Source Should Block On Slow Streaming* segura a tela até a célula vir. A outra saída é desligar a gravidade do corpo e ligar quando `UWorldPartitionSubsystem::IsStreamingCompleted` devolver verdadeiro.
- **O item largado não sai da memória:** ele nasce no nível que está sempre carregado. Limite quantos.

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
