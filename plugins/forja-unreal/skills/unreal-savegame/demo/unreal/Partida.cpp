// trecho: corpo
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
// fim: corpo
