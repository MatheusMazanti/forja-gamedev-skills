// trecho: corpo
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
// fim: corpo
