# Save system na Unreal

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9. `UE::Tasks` e `FTSTicker` pedem a 5.0 ou mais nova.

A engine já sabe transformar um `USaveGame` em bytes e onde cada plataforma guarda save. Falta o que esta skill cobra: a soma de verificação, a cópia do anterior, a versão e a recusa de save do futuro. Os seis arquivos fazem isso por cima dela.

| Arquivo | O que faz |
|---|---|
| `ArquivoDoSave.h` | envolve os bytes com soma, versão e ordem, e escolhe onde gravar e o que abrir |
| `DadosDoSave.h`, `MigracaoDoSave.h` | o que é salvo, e como um save antigo chega à versão atual |
| `SaveDoJogo.h`, `SaveDoJogo.cpp` | o subsistema: abre no começo, grava em segundo plano, ao ir para o fundo e ao sair |
| `SaveTestes.cpp` | os testes, no formato de automação da engine |

Copie os seis para `Source/<SeuJogo>/`. No `<SeuJogo>.Build.cs`, bastam `Core`, `CoreUObject` e `Engine`. Projeto só de Blueprint também serve: crie uma classe C++ vazia pelo editor, e a pasta `Source/` nasce.

**Não está aqui:** baú, porta e inimigo de cada fase, lista de slots, World Partition e console. É a `unreal-savegame`, que tem dono próprio: para usá-la, copie daqui só o `ArquivoDoSave.h`.

## O arquivo

A Unreal não oferece trocar o nome de um slot, e a página dela não diz o que sobra se o jogo morrer no meio de `SaveGameToSlot`. Então a cópia é o próprio save anterior: são dois slots, `save_a` e `save_b`, e cada gravação vai para o que **não** tem o save bom. Entre dois bons, vale o de maior ordem.

```cpp demo/unreal/ArquivoDoSave.h#arquivo
#pragma once
#include "CoreMinimal.h"
#include "Misc/Crc.h"
#include "Serialization/MemoryReader.h"
#include "Serialization/MemoryWriter.h"

enum class EEstadoDoSave : uint8 { Pronto, NaoExiste, Corrompido, VersaoNova };

struct FSaveLido
{
    EEstadoDoSave Estado = EEstadoDoSave::NaoExiste;
    int32 Versao = 0;
    int64 Ordem = 0;      // cresce a cada gravação: entre dois saves bons, vale o maior
    TArray<uint8> Dados;  // só quando está Pronto
    FString Slot;
};

/** O que envolve os dados: marca, soma, versão, ordem e tamanho. Este formato nunca muda, porque é por ele que uma versão antiga do jogo reconhece um save do futuro. */
struct FEnvelopeDoSave
{
    static constexpr uint32 Marca = 0x56534A46;
    static constexpr int32 ForaDaSoma = 8; // bytes da marca e da própria soma

    static TArray<uint8> Fechar(TArray<uint8> Dados, int32 Versao, int64 Ordem)
    {
        TArray<uint8> Bytes;
        FMemoryWriter Ar(Bytes);
        uint32 Inicio = Marca, Soma = 0;
        Ar << Inicio << Soma << Versao << Ordem << Dados;
        Soma = SomaDe(Bytes);
        Ar.Seek(4);
        Ar << Soma;
        return Bytes;
    }

    static FSaveLido Abrir(const TArray<uint8>& Bytes, int32 VersaoDoJogo)
    {
        FSaveLido Lido;
        Lido.Estado = EEstadoDoSave::Corrompido;
        if (Bytes.Num() < ForaDaSoma) { return Lido; }
        FMemoryReader Ar(Bytes);
        uint32 Inicio = 0, Soma = 0;
        Ar << Inicio << Soma;
        if (Inicio != Marca || Soma != SomaDe(Bytes)) { return Lido; }
        Ar << Lido.Versao << Lido.Ordem;
        if (Lido.Versao > VersaoDoJogo) { Lido.Estado = EEstadoDoSave::VersaoNova; return Lido; }
        Ar << Lido.Dados;
        if (!Ar.IsError()) { Lido.Estado = EEstadoDoSave::Pronto; }
        return Lido;
    }

private:
    static uint32 SomaDe(const TArray<uint8>& Bytes) { return FCrc::MemCrc32(Bytes.GetData() + ForaDaSoma, Bytes.Num() - ForaDaSoma); }
};

/** Onde os bytes moram. No jogo, os slots da engine; no teste, um disco que falha quando mandam. */
struct IDiscoDeSlots
{
    virtual ~IDiscoDeSlots() = default;
    virtual bool Existe(const FString& Slot) const = 0;
    virtual bool Ler(const FString& Slot, TArray<uint8>& Bytes) const = 0;
    virtual bool Gravar(const FString& Slot, const TArray<uint8>& Bytes) = 0;
    virtual bool Apagar(const FString& Slot) { return false; } // não é "= 0": o disco escrito antes desta função continua compilando, e quem apaga fica sabendo que não apagou
};

/** Um save em dois slots. Cada gravação vai para o slot que não tem o save bom, então nada que aconteça no meio dela perde o anterior. */
class FArquivoDoSave
{
public:
    /** Os dois slots de um save. Quem apaga o save apaga os dois. */
    static TArray<FString> Partes(const FString& Nome) { return {Nome + TEXT("_a"), Nome + TEXT("_b")}; }

    FArquivoDoSave(IDiscoDeSlots& InDisco, const FString& Nome, int32 InVersao) : Disco(InDisco), SlotA(Partes(Nome)[0]), SlotB(Partes(Nome)[1]), Versao(InVersao) {}

    FSaveLido Ler() const
    {
        const FSaveLido A = LerUm(SlotA), B = LerUm(SlotB);
        // Vem antes do save bom: abrir o mais velho em silêncio faria o jogador achar que perdeu horas.
        if (A.Estado == EEstadoDoSave::VersaoNova) { return A; }
        if (B.Estado == EEstadoDoSave::VersaoNova) { return B; }
        const bool bA = A.Estado == EEstadoDoSave::Pronto, bB = B.Estado == EEstadoDoSave::Pronto;
        if (bA && (!bB || A.Ordem > B.Ordem)) { return A; }
        if (bB) { return B; }
        FSaveLido Nenhum;
        if (A.Estado == EEstadoDoSave::Corrompido || B.Estado == EEstadoDoSave::Corrompido) { Nenhum.Estado = EEstadoDoSave::Corrompido; }
        return Nenhum;
    }

    /** Devolve false quando não gravou, e nesse caso o save anterior está inteiro. */
    bool Gravar(const TArray<uint8>& Dados)
    {
        const FSaveLido Atual = Ler();
        // Quem voltou para uma versão antiga do jogo perderia o progresso em dois autosaves, um em cada slot.
        if (Atual.Estado == EEstadoDoSave::VersaoNova) { return false; }
        const FString& Alvo = Atual.Estado == EEstadoDoSave::Pronto && Atual.Slot == SlotA ? SlotB : SlotA;
        const TArray<uint8> Bytes = FEnvelopeDoSave::Fechar(Dados, Versao, Atual.Ordem + 1);
        TArray<uint8> Volta;
        return Disco.Gravar(Alvo, Bytes) && Disco.Ler(Alvo, Volta) && Volta == Bytes;
    }

    /** Apaga os dois slots. Só com um apagado, Ler() abre o outro, e a partida perdida volta. Devolve false se sobrou algum. */
    bool Apagar()
    {
        const FSaveLido Atual = Ler();
        if (Atual.Estado == EEstadoDoSave::VersaoNova) { return false; } // a mesma recusa de Gravar()
        const bool bNoA = Atual.Slot == SlotA;
        const FString& Velho = bNoA ? SlotB : SlotA; // sai primeiro: se o jogo morre no meio, sobra o save de agora, e não o antigo
        const FString& Novo = bNoA ? SlotA : SlotB;
        return (!Disco.Existe(Velho) || Disco.Apagar(Velho)) && (!Disco.Existe(Novo) || Disco.Apagar(Novo));
    }

private:
    FSaveLido LerUm(const FString& Slot) const
    {
        FSaveLido Lido;
        TArray<uint8> Bytes;
        if (Disco.Existe(Slot))
        {
            if (Disco.Ler(Slot, Bytes)) { Lido = FEnvelopeDoSave::Abrir(Bytes, Versao); }
            else { Lido.Estado = EEstadoDoSave::Corrompido; }
        }
        Lido.Slot = Slot;
        return Lido;
    }

    IDiscoDeSlots& Disco;
    FString SlotA, SlotB;
    int32 Versao;
};
```

Os testes gravam em um disco de mentira e param no meio: o jogo morre em cada byte possível da gravação, e o save anterior abre em todos os casos. Também trocam um bit em cada byte do arquivo, abrem um save da versão seguinte e um da 99, e mandam dois autosaves por cima.

## Os dados e a migração

```cpp demo/unreal/DadosDoSave.h#dados
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/SaveGame.h"
#include "DadosDoSave.generated.h"

/** O que o jogo salva: números, textos e identificadores. Nenhum ponteiro para ator ou asset. */
USTRUCT(BlueprintType)
struct FDadosDoJogo
{
    GENERATED_BODY()

    UPROPERTY(BlueprintReadWrite, Category = "Save") int32 Moedas = 0;
    UPROPERTY(BlueprintReadWrite, Category = "Save") TArray<FName> Fases;   // identificadores das fases vencidas
    UPROPERTY(BlueprintReadWrite, Category = "Save") TArray<FName> Objetos; // o que já foi aberto ou recolhido

    // Campos de versões antigas. Só a migração mexe neles. Não apague nem mude o nome: é por ele que o valor chega aqui.
    UPROPERTY() int32 Ouro = 0;            // versão 1
    UPROPERTY() bool bPassouFase1 = false; // versões 1 e 2
};

/** O objeto que a engine transforma em bytes. Mudar o nome desta classe esconde os saves antigos: veja "Só na Unreal". */
UCLASS()
class UDadosDoSave : public USaveGame
{
    GENERATED_BODY()
public:
    UPROPERTY(BlueprintReadWrite, Category = "Save") FDadosDoJogo Jogo;
};
```

```cpp demo/unreal/MigracaoDoSave.h#migracao
#pragma once
#include "CoreMinimal.h"
#include "DadosDoSave.h"

/** Leva um save antigo até a versão atual, um degrau por vez. Nunca edite um degrau já publicado: acrescente outro no fim. */
struct FMigracaoDoSave
{
    using FDegrau = void (*)(FDadosDoJogo&);

    static const TArray<FDegrau>& Degraus()
    {
        static const TArray<FDegrau> Lista = {
            // 1 para 2: "Ouro" virou "Moedas".
            [](FDadosDoJogo& D) { D.Moedas = D.Ouro; D.Ouro = 0; },
            // 2 para 3: a única fase marcada virou uma lista.
            [](FDadosDoJogo& D) { if (D.bPassouFase1) { D.Fases.AddUnique(TEXT("1")); } D.bPassouFase1 = false; },
        };
        return Lista;
    }

    /** A versão que este jogo grava. Sai do número de degraus: acrescentar um degrau já sobe a versão, e não dá para esquecer um dos dois. */
    static int32 Versao() { return Degraus().Num() + 1; }

    static void Subir(FDadosDoJogo& Dados, int32 De)
    {
        for (int32 V = FMath::Max(De, 1); V < Versao(); V++) { Degraus()[V - 1](Dados); }
    }
};
```

A engine grava cada campo pelo nome. Campo que não existe mais é ignorado, e campo novo fica com o valor da classe. Por isso, na Unreal, a versão antiga e a nova moram na mesma `struct`.

**Para mudar o formato depois de publicar a versão 3:**

1. Acrescente o campo novo em `FDadosDoJogo`. O campo velho fica onde está, com o mesmo nome, e desce para o grupo das versões antigas.
2. Acrescente um degrau no fim da lista. A versão vira 4 sozinha:

```cpp
// 3 para 4: quem já jogava começa com 3 vidas.
[](FDadosDoJogo& D) { D.Vidas = 3; },
```

**Só acrescentou um campo que começa em zero?** Não precisa de degrau. Só que uma versão antiga do jogo também abre esse save, ignora o campo e o apaga na próxima gravação. Se isso importa, suba a versão com um degrau de corpo vazio.

## O dono do save

Um *Game Instance Subsystem* nasce com o jogo, atravessa as trocas de fase e não precisa estar em cena nenhuma. Não há nada a ligar no projeto: compilou, ele existe.

```cpp demo/unreal/SaveDoJogo.h#cabecalho
#pragma once
#include "CoreMinimal.h"
#include "Containers/Ticker.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "Tasks/Task.h"
#include "ArquivoDoSave.h"
#include "SaveDoJogo.generated.h"

class UDadosDoSave;

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FAvisoDoSave, const FText&, Mensagem);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FSalvando, bool, bSalvando);

/** Os slots da engine, que sabe onde cada plataforma guarda save. */
struct FSlotsDaEngine : public IDiscoDeSlots
{
    int32 Usuario = 0;
    virtual bool Existe(const FString& Slot) const override;
    virtual bool Ler(const FString& Slot, TArray<uint8>& Bytes) const override;
    virtual bool Gravar(const FString& Slot, const TArray<uint8>& Bytes) override;
    virtual bool Apagar(const FString& Slot) override;
};

/** Nasce com o jogo e atravessa as trocas de fase. Abre o save antes da primeira fase e grava sozinho. */
UCLASS()
class USaveDoJogo : public UGameInstanceSubsystem
{
    GENERATED_BODY()
public:
    virtual void Initialize(FSubsystemCollectionBase& Colecao) override;
    virtual void Deinitialize() override;

    UFUNCTION(BlueprintPure, Category = "Save") UDadosDoSave* GetDados() const { return Dados; }

    /** Chame depois de mexer nos dados. Pedidos próximos viram uma gravação só. */
    UFUNCTION(BlueprintCallable, Category = "Save") void MarcarAlterado() { bAlterado = true; }

    /** Grava já e espera terminar. Use em "Salvar e sair". Devolve false se o progresso não está no disco. */
    UFUNCTION(BlueprintCallable, Category = "Save") bool GravarAgora();

    /** A corrida acabou, ou o jogador pediu para recomeçar. Devolve false se o save continua no disco. */
    UFUNCTION(BlueprintCallable, Category = "Save") bool Apagar();

    /** O último aviso. A tela que nasce depois do save lê aqui o que perdeu. */
    UFUNCTION(BlueprintPure, Category = "Save") FText GetUltimoAviso() const { return UltimoAviso; }

    UPROPERTY(BlueprintAssignable, Category = "Save") FAvisoDoSave AoAvisar;
    UPROPERTY(BlueprintAssignable, Category = "Save") FSalvando AoSalvar;

private:
    void Abrir();
    void Recomecar();
    bool Passo(float Dt);
    void IrParaOFundo();
    void Terminar(bool bGravou);
    void Avisar(const FText& Mensagem);

    UPROPERTY() TObjectPtr<UDadosDoSave> Dados;
    FSlotsDaEngine Disco;
    TUniquePtr<FArquivoDoSave> Arquivo;
    UE::Tasks::TTask<bool> Tarefa; // a gravação em segundo plano; nunca há duas
    FTSTicker::FDelegateHandle Relogio;
    FText UltimoAviso;
    bool bAlterado = false, bBloqueado = false;
    int32 Espera = 0; // s até o próximo autosave
};
```

```cpp demo/unreal/SaveDoJogo.cpp#corpo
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
```

- **No jogo, em C++:** `USaveDoJogo* Save = GetGameInstance()->GetSubsystem<USaveDoJogo>();`, depois `Save->GetDados()->Jogo.Moedas += 10;` e `Save->MarcarAlterado();`.
- **No Blueprint:** o nó *Get SaveDoJogo* aparece na busca do grafo. Dele saem *Get Dados*, *Marcar Alterado*, *Gravar Agora* e *Apagar*. Em *Salvar e sair*, chame *Gravar Agora* e, se devolver falso, pergunte antes de fechar.
- **Na interface:** no *Event Construct* do widget de aviso, ligue-se a *Ao Avisar* e leia *Get Ultimo Aviso*. O save abre antes de existir tela, e quem só escuta o evento perde o aviso de save danificado. *Ao Salvar* liga e desliga o ícone.
- **Fim da corrida ou *Recomeçar*:** `Save->Apagar();`, que devolve `false` se o save continua no disco. `DeleteGameInSlot` em um slot só traz a partida perdida de volta, pelo outro. O recorde que fica mora em outro save, gravado antes: outro `FArquivoDoSave`, com outro nome.
- **Nunca ponha nos dados um estado passageiro.** Eles podem ir para o disco a qualquer segundo. Guarde o último ponto seguro, e não a posição no meio de uma queda.
- **Save que não abriu não é sobrescrito.** Versão mais nova ou classe que a engine não achou: o jogo avisa e para de gravar, em vez de começar do zero por cima.
- **O que roda em cada thread:** `SaveGameToMemory` lê objetos do jogo e fica na thread dele. A escrita, a leitura de volta e a soma vão para outra. `GravarAgora` espera a que estiver em curso.

## Conferir no editor

- Rode, chame `MarcarAlterado` e espere 2 s: em `Saved/SaveGames/` aparece `save_a.sav`. Na segunda gravação, 30 s depois ou com `GravarAgora`, `save_b.sav`. Nunca um terceiro.
- Grave duas vezes e chame `Apagar`: os dois arquivos somem, e o jogo aberto de novo começa do zero.
- Estrague o mais novo dos dois em um editor hexadecimal, trocando um byte, e rode de novo: o jogo abre o outro. Estrague os dois: *Ao Avisar* dispara com o aviso de danificado.
- Acrescente um degrau de corpo vazio, grave uma vez, tire o degrau e rode duas vezes: o aviso é de versão mais nova, e a data dos dois arquivos não muda.
- `stat unit` durante o autosave: a linha *Game* não pode dar um salto. Se der, o que pesa é o `SaveGameToMemory`: salve menos coisas.
- `SaveTestes.cpp`, no mesmo módulo, aparece no *Session Frontend* como `Forja.Save`.
- No aparelho: ganhe uma moeda, aperte Home, feche o jogo pela lista de recentes e abra de novo. A moeda está lá.

## Só na Unreal

- **Classe de save com outro nome.** Os bytes guardam o caminho da classe. Mudou o nome de `UDadosDoSave`, ou o do módulo, e `LoadGameFromMemory` pode devolver nulo: o subsistema avisa e para de gravar. Escolha o nome antes de publicar e não mexa mais. Se já mudou, a `unreal-savegame` mostra como abrir o save sem depender do nome.
- **Valor inicial da classe não muda depois de publicar.** A engine só grava o campo que difere do valor inicial. Quem tinha 0 moedas gravou "nada", e trocar o inicial para 50 dá 50 a esse jogador. Deixe os campos em zero e dê os valores de quem começa ao criar o jogo novo.
- **`UPROPERTY` esquecido.** Campo sem ela não vai para o arquivo, e nada avisa. `Transient` também não vai.
- **Ponteiro no save.** Ator não volta. Referência a asset vira um caminho, que quebra quando alguém move o asset. Salve um `FName` que você escolheu e procure o item por ele em uma Data Table.
- **Enum vai pelo nome, e o número não importa.** É o contrário da Unity: mudar a ordem é seguro, e mudar o nome de um valor pede `+EnumRedirects`.
- **Dois jogadores no mesmo Play In Editor** são dois jogos no mesmo arquivo, e um apaga o do outro.
- **Servidor dedicado também cria o subsistema.** Se ele não salva, devolva `false` em `ShouldCreateSubsystem`.

O que é da documentação: `SaveGameToMemory` grava tudo que não é `Transient` ([página](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UGameplayStatics/SaveGameToMemory)), a pasta `Saved/SaveGames` ([salvar e carregar](https://dev.epicgames.com/documentation/en-us/unreal-engine/saving-and-loading-your-game-in-unreal-engine)), a vida do subsistema ([subsistemas](https://dev.epicgames.com/documentation/en-us/unreal-engine/programming-subsystems-in-unreal-engine)), a troca de nome de valor de enum ([Core Redirects](https://dev.epicgames.com/documentation/en-us/unreal-engine/core-redirects-in-unreal-engine)), as [tarefas](https://dev.epicgames.com/documentation/en-us/unreal-engine/tasks-systems-in-unreal-engine) e o aviso de que o sistema pode encerrar o jogo no fundo ([FCoreDelegates](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FCoreDelegates)), abertas em 30/12/2026. Que só o valor diferente do inicial é gravado e que enum vai pelo nome é conhecimento da área: a primeira coisa a conferir no seu projeto.
