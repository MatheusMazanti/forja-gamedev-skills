// trecho: corpo
#include "SaveDoJogo.h"
#include "DadosDoSave.h"
#include "Kismet/GameplayStatics.h"
#include "MigracaoDoSave.h"
#include "Misc/CoreDelegates.h"

namespace { constexpr int32 Intervalo = 30; } // s, no mínimo, entre dois autosaves

bool FSlotsDaEngine::Existe(const FString& Slot) const { return UGameplayStatics::DoesSaveGameExist(Slot, Usuario); }
bool FSlotsDaEngine::Ler(const FString& Slot, TArray<uint8>& Bytes) const { return UGameplayStatics::LoadDataFromSlot(Bytes, Slot, Usuario); }
bool FSlotsDaEngine::Gravar(const FString& Slot, const TArray<uint8>& Bytes) { return UGameplayStatics::SaveDataToSlot(Bytes, Slot, Usuario); }
bool FSlotsDaEngine::Apagar(const FString& Slot) { return UGameplayStatics::DeleteGameInSlot(Slot, Usuario); }

void USaveDoJogo::Initialize(FSubsystemCollectionBase& Colecao)
{
    Super::Initialize(Colecao);
    Arquivo = MakeUnique<FArquivoDoSave>(Disco, TEXT("save"), FMigracaoDoSave::Versao());
    Abrir();
    FCoreDelegates::ApplicationWillEnterBackgroundDelegate.AddUObject(this, &USaveDoJogo::IrParaOFundo);
    FTickerDelegate ACadaSegundo;
    ACadaSegundo.BindUObject(this, &USaveDoJogo::Passo);
    Relogio = FTSTicker::GetCoreTicker().AddTicker(ACadaSegundo, 1.f);
}

void USaveDoJogo::Deinitialize()
{
    GravarAgora();
    FTSTicker::RemoveTicker(Relogio);
    FCoreDelegates::ApplicationWillEnterBackgroundDelegate.RemoveAll(this);
    Super::Deinitialize();
}

void USaveDoJogo::Recomecar() { Dados = Cast<UDadosDoSave>(UGameplayStatics::CreateSaveGameObject(UDadosDoSave::StaticClass())); }

void USaveDoJogo::Abrir()
{
    Recomecar();
    const FSaveLido Lido = Arquivo->Ler();
    if (Lido.Estado == EEstadoDoSave::Corrompido) { Avisar(NSLOCTEXT("Save", "Danificado", "O save e a cópia estão danificados.")); }
    if (Lido.Estado == EEstadoDoSave::VersaoNova) { bBloqueado = true; Avisar(NSLOCTEXT("Save", "VersaoNova", "Save de uma versão mais nova. Atualize o jogo para continuar.")); }
    if (Lido.Estado != EEstadoDoSave::Pronto) { return; }
    if (UDadosDoSave* Aberto = Cast<UDadosDoSave>(UGameplayStatics::LoadGameFromMemory(Lido.Dados)))
    {
        FMigracaoDoSave::Subir(Aberto->Jogo, Lido.Versao);
        Dados = Aberto;
        return;
    }
    // Os bytes estão certos, e a engine não achou a classe: alguém mudou o nome dela. O save está lá, e o jogo novo não pode gravar por cima.
    bBloqueado = true;
    Avisar(NSLOCTEXT("Save", "NaoAbriu", "Não foi possível abrir o save."));
}

bool USaveDoJogo::Passo(float Dt)
{
    if (Tarefa.IsValid() && Tarefa.IsCompleted()) { Terminar(Tarefa.GetResult()); }
    if (Espera > 0) { Espera--; }
    if (!bAlterado || bBloqueado || Espera > 0 || Tarefa.IsValid()) { return true; }
    // Os objetos do jogo só podem ser lidos aqui, na thread do jogo. O disco, que é a parte lenta, fica para a outra.
    TArray<uint8> Foto;
    if (!UGameplayStatics::SaveGameToMemory(Dados, Foto)) { Terminar(false); return true; }
    bAlterado = false;
    AoSalvar.Broadcast(true);
    FArquivoDoSave* Destino = Arquivo.Get();
    Tarefa = UE::Tasks::Launch(UE_SOURCE_LOCATION, [Destino, Foto]() { return Destino->Gravar(Foto); });
    return true; // false desligaria o relógio
}

bool USaveDoJogo::GravarAgora()
{
    if (Tarefa.IsValid()) { Terminar(Tarefa.GetResult()); } // espera a que está em curso: duas ao mesmo tempo escolheriam o mesmo slot
    if (bBloqueado) { return false; }
    if (!bAlterado) { return true; }
    TArray<uint8> Foto;
    bAlterado = false;
    Terminar(UGameplayStatics::SaveGameToMemory(Dados, Foto) && Arquivo->Gravar(Foto));
    return !bAlterado;
}

bool USaveDoJogo::Apagar()
{
    if (Tarefa.IsValid()) { Terminar(Tarefa.GetResult()); } // a gravação em curso termina antes: depois, ela traria o save de volta
    if (bBloqueado || !Arquivo->Apagar()) { Avisar(NSLOCTEXT("Save", "NaoApagou", "Não foi possível apagar o save.")); return false; }
    Recomecar();
    bAlterado = false;
    return true;
}

// No celular, o sistema pode encerrar o jogo que está no fundo sem avisar. Esta é a última chance, e precisa terminar antes de a função voltar.
void USaveDoJogo::IrParaOFundo() { GravarAgora(); }

void USaveDoJogo::Terminar(bool bGravou)
{
    Tarefa = {};
    Espera = Intervalo;
    AoSalvar.Broadcast(false);
    if (bGravou) { return; }
    bAlterado = true; // tenta de novo no próximo intervalo
    Avisar(NSLOCTEXT("Save", "Falhou", "Não foi possível salvar.")); // nunca falhe calado: o jogador fecha achando que salvou
}

void USaveDoJogo::Avisar(const FText& Mensagem)
{
    UltimoAviso = Mensagem;
    AoAvisar.Broadcast(Mensagem);
}
// fim: corpo
