# Salas, troca de fase e servidor dedicado

**Prova:** compila; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9. Salas não têm teste: dependem do serviço.

## Qual plugin

| Seu caso | Use |
|---|---|
| Jogo que sai logo, em Steam, Epic ou consoles | **Online Subsystem**. É o que a Epic recomenda para título que vai ser lançado em breve |
| Projeto longo, ou serviço próprio | **Online Services**, o sucessor. Na 5.9 a página dele ainda diz Beta, e que não foi testado em jogo lançado |
| Teste entre máquinas da mesma casa | nenhum: `open 192.168.0.10` no console do cliente |

A comparação é da [página do Online Services](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-online-services-in-unreal-engine) (aberta em 30/12/2026).

Um menu simples cabe em Blueprint, com *Create Session*, *Find Sessions*, *Join Session* e *Destroy Session*. O código abaixo é para quando faltam três coisas que eles não fazem sozinhos: filtrar as salas do seu jogo, soltar a sala velha antes de abrir outra, e contar por que a pessoa voltou ao menu.

## A sala

```cpp demo/unreal/SalaOnline.h#sala
#pragma once
#include "CoreMinimal.h"
#include "Engine/Engine.h"
#include "Interfaces/OnlineSessionInterface.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "Templates/Function.h"
#include "SalaOnline.generated.h"

USTRUCT(BlueprintType)
struct FSalaAchada
{
    GENERATED_BODY()

    UPROPERTY(BlueprintReadOnly, Category = "Sala") FString Dono;
    UPROPERTY(BlueprintReadOnly, Category = "Sala") int32 VagasLivres = 0;
    UPROPERTY(BlueprintReadOnly, Category = "Sala") int32 Ping = -1; // ms. -1 em lobby: o Steam só sabe depois de entrar
};

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FAoAcharSalas, const TArray<FSalaAchada>&, Salas);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FAoFalharSala, const FString&, Motivo);

/** Abrir, procurar, entrar e sair, pelo Online Subsystem. Vive no Game Instance: atravessa a troca de fase e a queda da conexão. */
UCLASS()
class USalaOnline : public UGameInstanceSubsystem
{
    GENERATED_BODY()
public:
    virtual void Initialize(FSubsystemCollectionBase& Collection) override;
    virtual void Deinitialize() override;

    UFUNCTION(BlueprintCallable, Category = "Sala") void Abrir(FName Fase, int32 Vagas = 4, bool bRedeLocal = false);
    UFUNCTION(BlueprintCallable, Category = "Sala") void Procurar(bool bRedeLocal = false);
    UFUNCTION(BlueprintCallable, Category = "Sala") void Entrar(int32 Qual);
    UFUNCTION(BlueprintCallable, Category = "Sala") void Sair();

    UPROPERTY(BlueprintAssignable, Category = "Sala") FAoAcharSalas AoAchar;
    UPROPERTY(BlueprintAssignable, Category = "Sala") FAoFalharSala AoFalhar;
    /** O menu lê ao abrir: quem caiu da partida chega nele depois do evento. */
    UPROPERTY(BlueprintReadWrite, Category = "Sala") FString UltimoMotivo;

private:
    void SemSalaVelha(TFunction<void()> Fazer);
    void EntrarEm(FOnlineSessionSearchResult Sala);
    void Falhar(const FString& Motivo);

    void AoCriar(FName Nome, bool bDeuCerto);
    void AoDestruir(FName Nome, bool bDeuCerto);
    void AoTerminarBusca(bool bDeuCerto);
    void AoEntrar(FName Nome, EOnJoinSessionCompleteResult::Type Resultado);
    void AoAceitarConvite(const bool bDeuCerto, const int32 Jogador, FUniqueNetIdPtr Quem, const FOnlineSessionSearchResult& Sala);
    void AoCair(UWorld* Mundo, UNetDriver* Rede, ENetworkFailure::Type Tipo, const FString& Detalhe);

    IOnlineSessionPtr Sessoes;
    TSharedPtr<FOnlineSessionSearch> Busca;
    TFunction<void()> Depois; // o que fazer quando a sala velha terminar de fechar
    FName FaseDaSala;
};
```

```cpp demo/unreal/SalaOnline.cpp#sala-corpo
#include "SalaOnline.h"
#include "Engine/GameInstance.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/GameplayStatics.h"
#include "Online/OnlineSessionNames.h"
#include "OnlineSessionSettings.h"
#include "OnlineSubsystem.h"

namespace { const FName ChaveDoJogo(TEXT("JOGO")); const FString NomeDoJogo(TEXT("SeuJogo")); } // o AppId 480 do Steam é de todo mundo: sem filtro, aparecem salas de outros jogos

void USalaOnline::Initialize(FSubsystemCollectionBase& Collection)
{
    Super::Initialize(Collection);
    if (const IOnlineSubsystem* Servico = IOnlineSubsystem::Get()) { Sessoes = Servico->GetSessionInterface(); }
    if (GEngine) { GEngine->OnNetworkFailure().AddUObject(this, &USalaOnline::AoCair); }
    if (!Sessoes.IsValid()) { return; } // sem serviço, sobra entrar pelo endereço: open 192.168.0.10
    Sessoes->OnCreateSessionCompleteDelegates.AddUObject(this, &USalaOnline::AoCriar);
    Sessoes->OnDestroySessionCompleteDelegates.AddUObject(this, &USalaOnline::AoDestruir);
    Sessoes->OnFindSessionsCompleteDelegates.AddUObject(this, &USalaOnline::AoTerminarBusca);
    Sessoes->OnJoinSessionCompleteDelegates.AddUObject(this, &USalaOnline::AoEntrar);
    Sessoes->OnSessionUserInviteAcceptedDelegates.AddUObject(this, &USalaOnline::AoAceitarConvite);
}

void USalaOnline::Deinitialize()
{
    if (GEngine) { GEngine->OnNetworkFailure().RemoveAll(this); }
    if (Sessoes.IsValid())
    {
        Sessoes->OnCreateSessionCompleteDelegates.RemoveAll(this);
        Sessoes->OnDestroySessionCompleteDelegates.RemoveAll(this);
        Sessoes->OnFindSessionsCompleteDelegates.RemoveAll(this);
        Sessoes->OnJoinSessionCompleteDelegates.RemoveAll(this);
        Sessoes->OnSessionUserInviteAcceptedDelegates.RemoveAll(this);
        Sessoes.Reset();
    }
    Super::Deinitialize();
}

void USalaOnline::Falhar(const FString& Motivo)
{
    UltimoMotivo = Motivo;
    AoFalhar.Broadcast(Motivo);
}

// A sala de antes continua registrada até alguém destruí-la, mesmo depois de voltar ao menu. Com ela lá, criar ou entrar em outra falha.
void USalaOnline::SemSalaVelha(TFunction<void()> Fazer)
{
    if (!Sessoes.IsValid()) { Falhar(TEXT("sem serviço online")); return; }
    if (!Sessoes->GetNamedSession(NAME_GameSession)) { Fazer(); return; }
    Depois = MoveTemp(Fazer);
    Sessoes->DestroySession(NAME_GameSession);
}

void USalaOnline::AoDestruir(FName Nome, bool bDeuCerto)
{
    TFunction<void()> Agora = MoveTemp(Depois);
    Depois = nullptr;
    if (Agora) { Agora(); }
}

void USalaOnline::Abrir(FName Fase, int32 Vagas, bool bRedeLocal)
{
    FaseDaSala = Fase;
    SemSalaVelha([this, Vagas, bRedeLocal]()
    {
        FOnlineSessionSettings Ajustes;
        Ajustes.NumPublicConnections = Vagas;
        Ajustes.bIsLANMatch = bRedeLocal;
        Ajustes.bShouldAdvertise = true;
        Ajustes.bAllowJoinInProgress = true;
        Ajustes.bAllowInvites = true;
        Ajustes.bUsesPresence = Ajustes.bAllowJoinViaPresence = Ajustes.bUseLobbiesIfAvailable = !bRedeLocal; // jogador que hospeda usa lobby; servidor dedicado, não
        Ajustes.Set(ChaveDoJogo, NomeDoJogo, EOnlineDataAdvertisementType::ViaOnlineService);
        if (!Sessoes->CreateSession(0, NAME_GameSession, Ajustes)) { Falhar(TEXT("não deu para criar a sala")); }
    });
}

void USalaOnline::AoCriar(FName Nome, bool bDeuCerto)
{
    if (!bDeuCerto) { Falhar(TEXT("não deu para criar a sala")); return; }
    UGameplayStatics::OpenLevel(GetGameInstance(), FaseDaSala, true, TEXT("listen")); // sem listen, a fase abre e ninguém consegue entrar
}

void USalaOnline::Procurar(bool bRedeLocal)
{
    if (!Sessoes.IsValid()) { Falhar(TEXT("sem serviço online")); return; }
    Busca = MakeShared<FOnlineSessionSearch>();
    Busca->bIsLanQuery = bRedeLocal;
    Busca->MaxSearchResults = 50;
    if (!bRedeLocal)
    {
        Busca->QuerySettings.Set(SEARCH_LOBBIES, true, EOnlineComparisonOp::Equals);
        Busca->QuerySettings.Set(ChaveDoJogo, NomeDoJogo, EOnlineComparisonOp::Equals);
    }
    if (!Sessoes->FindSessions(0, Busca.ToSharedRef())) { Falhar(TEXT("a busca não começou")); }
}

void USalaOnline::AoTerminarBusca(bool bDeuCerto)
{
    TArray<FSalaAchada> Salas;
    if (bDeuCerto && Busca.IsValid())
    {
        for (const FOnlineSessionSearchResult& Achada : Busca->SearchResults) // na mesma ordem da busca: Entrar recebe a posição na lista
        {
            FSalaAchada Sala;
            Sala.Dono = Achada.Session.OwningUserName;
            Sala.VagasLivres = Achada.Session.NumOpenPublicConnections;
            const FOnlineSessionSettings& Ajustes = Achada.Session.SessionSettings;
            if (Ajustes.bIsLANMatch || Ajustes.bIsDedicated) { Sala.Ping = Achada.PingInMs; }
            Salas.Add(Sala);
        }
    }
    AoAchar.Broadcast(Salas);
}

void USalaOnline::Entrar(int32 Qual)
{
    if (Busca.IsValid() && Busca->SearchResults.IsValidIndex(Qual)) { EntrarEm(Busca->SearchResults[Qual]); }
}

void USalaOnline::EntrarEm(FOnlineSessionSearchResult Sala)
{
    if (!Sala.Session.SessionSettings.bIsLANMatch) { Sala.Session.SessionSettings.bUsesPresence = Sala.Session.SessionSettings.bUseLobbiesIfAvailable = true; } // no Steam, os dois podem voltar da busca diferentes, e a entrada falha
    SemSalaVelha([this, Sala]()
    {
        if (!Sessoes->JoinSession(0, NAME_GameSession, Sala)) { Falhar(TEXT("não deu para entrar")); }
    });
}

void USalaOnline::AoAceitarConvite(const bool bDeuCerto, const int32 Jogador, FUniqueNetIdPtr Quem, const FOnlineSessionSearchResult& Sala)
{
    if (bDeuCerto) { EntrarEm(Sala); } else { Falhar(TEXT("o convite não vale mais")); }
}

void USalaOnline::AoEntrar(FName Nome, EOnJoinSessionCompleteResult::Type Resultado)
{
    if (Resultado == EOnJoinSessionCompleteResult::SessionIsFull) { Falhar(TEXT("a sala encheu")); return; }
    if (Resultado == EOnJoinSessionCompleteResult::SessionDoesNotExist) { Falhar(TEXT("a sala já fechou")); return; }
    if (Resultado != EOnJoinSessionCompleteResult::Success) { Falhar(FString(TEXT("não deu para entrar: ")) + LexToString(Resultado)); return; }
    FString Endereco;
    if (!Sessoes->GetResolvedConnectString(NAME_GameSession, Endereco)) { Falhar(TEXT("a sala não disse o endereço dela")); return; }
    if (APlayerController* Eu = UGameplayStatics::GetPlayerController(GetGameInstance(), 0)) { Eu->ClientTravel(Endereco, TRAVEL_Absolute); } // entrar na sessão não leva ninguém ao jogo: esta linha leva
}

// O botão Sair chama. A engine leva todos de volta ao menu, que é o Game Default Map.
void USalaOnline::Sair()
{
    if (Sessoes.IsValid() && Sessoes->GetNamedSession(NAME_GameSession)) { Sessoes->DestroySession(NAME_GameSession); }
    GetGameInstance()->ReturnToMainMenu();
}

// O anfitrião fechou o jogo, ou a rede caiu. A engine já devolve o cliente ao menu; falta soltar a sala e contar o que houve.
void USalaOnline::AoCair(UWorld* Mundo, UNetDriver* Rede, ENetworkFailure::Type Tipo, const FString& Detalhe)
{
    if (Mundo && (Mundo->IsNetMode(NM_ListenServer) || Mundo->IsNetMode(NM_DedicatedServer))) { return; } // quem hospeda recebe o mesmo evento quando um convidado cai: a sala dele continua
    if (Sessoes.IsValid() && Sessoes->GetNamedSession(NAME_GameSession)) { Sessoes->DestroySession(NAME_GameSession); }
    Falhar(TEXT("a conexão com a partida caiu"));
}
```

No Widget do menu, pegue o `SalaOnline` com o nó *Get SalaOnline* (é um *Game Instance Subsystem*). `Abrir` recebe o caminho da fase, `/Game/Fases/Fase01`. Ao abrir o menu, leia `UltimoMotivo`, mostre se não estiver vazio, e limpe.

`Ping` só vale na rede local e em servidor dedicado; em lobby ele vem -1, e a tela não o mostra. A página do Steam diz que nada se sabe de um lobby antes de entrar, nem o ping nem quanta gente há: trate `VagasLivres` como palpite, e "a sala encheu" como resposta normal.

`SEARCH_LOBBIES` entrou no lugar de `SEARCH_PRESENCE`, que ficou obsoleto na 5.5. Se o `#include "Online/OnlineSessionNames.h"` não for encontrado, o nome está em `OnlineSessionSettings.h` ou falta o módulo `OnlineBase` no `Build.cs`. Isso, e a exigência do Steam de `bUsesPresence` igual a `bUseLobbiesIfAvailable`, vêm de relatos de quem usa: confirme na sua versão.

### Steam

Ligue o plugin *Online Subsystem Steam*. Em `Config/DefaultEngine.ini`:

```text
[/Script/Engine.GameEngine]
+NetDriverDefinitions=(DefName="GameNetDriver",DriverClassName="OnlineSubsystemSteam.SteamNetDriver",DriverClassNameFallback="OnlineSubsystemUtils.IpNetDriver")

[OnlineSubsystem]
DefaultPlatformService=Steam

[OnlineSubsystemSteam]
bEnabled=true
SteamDevAppId=480

[/Script/OnlineSubsystemSteam.SteamNetDriver]
NetConnectionClassName="OnlineSubsystemSteam.SteamNetConnection"
```

São as linhas da [página do Steam](https://dev.epicgames.com/documentation/en-us/unreal-engine/online-subsystem-steam-interface-in-unreal-engine) (aberta em 30/12/2026). Com sessões em vez de lobbies, ela pede também `bInitServerOnClient=true`. O AppId 480 é de teste e de todo mundo: troque `NomeDoJogo` no código, ou aparecem salas de estranhos. Teste com **duas contas em duas máquinas**, em *Standalone Game* ou no jogo empacotado: na janela do editor, o Steam não abre.

Sem Steam, `DefaultPlatformService=Null` só acha salas na rede local.

## Trocar de fase sem desconectar

1. `bUseSeamlessTravel = true` no *Game Mode*: já está no `ModoDaPartida`. A fase nova usa o mesmo *Game Mode*, ou placar e bolsa somem: o jeito seguro é escolhê-lo em *Project Settings → Maps & Modes → Default GameMode*, e deixar em *None* o *GameMode Override* das fases. Se escapar, o log do servidor avisa em `LogJogadorDaPartida`.
2. Crie uma fase vazia e escolha em *Project Settings → Maps & Modes → Transition Map*. Ela fica na memória enquanto a velha sai e a nova entra. Sem escolher, a engine usa uma vazia.
3. Chame `GetWorld()->ServerTravel("/Game/Fases/Fase02?listen")` **no servidor**. Os clientes vão junto. Nunca `OpenLevel` no meio da partida: no servidor, derruba todo mundo; no cliente, tira só quem chamou.
4. Copie em `CopyProperties` o que precisa atravessar. O resto nasce de novo: personagem, *Game State* e atores da fase.

A primeira conexão e a volta ao menu são sempre viagens com corte.

No editor, a viagem contínua vem desligada: `net.AllowPIESeamlessTravel 1`, ou teste em *Standalone Game*, que é o que a Epic indica. No jogo empacotado, a fase que só aparece em texto precisa estar em *Project Settings → Packaging → List of maps to include*. Fora dela, a viagem falha só na versão final.

## Quem entra no meio

- Tudo o que é variável replicada chega sozinho. O que foi RPC, não.
- `PostLogin` é o primeiro lugar seguro para falar com o controle dele.
- `PreLogin` recusa a entrada: escreva o motivo em `ErrorMessage`. Partida cheia, versão diferente, banido.
- Se a partida não aceita atrasados, `bAllowJoinInProgress = false` na sala, e ainda assim recuse em `PreLogin`: quem tem o endereço entra sem passar pela sala.

## Servidor dedicado

Precisa da engine **compilada do código-fonte**: a do Epic Games Launcher não faz o alvo de servidor. Crie `Source/<SeuJogo>Server.Target.cs` (não executado aqui):

```csharp
using UnrealBuildTool;

public class SeuJogoServerTarget : TargetRules
{
    public SeuJogoServerTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Server;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("SeuJogo");
    }
}
```

Escolha *Server Default Map* em *Maps & Modes*. O comando de empacotar está em `unreal-workflow`. Depois:

```bash
./SeuJogoServer.exe -log -port=7777
./SeuJogo.exe 127.0.0.1:7777 -WINDOWED -ResX=800 -ResY=450
```

`SeuJogo.exe` é o alvo *Game*, que o projeto já tem, e entra no dedicado. Para entregar um executável sem o código do servidor, crie também `Source/SeuJogoClient.Target.cs`, igual ao de cima, com `Client` no lugar de `Server` nos nomes e `TargetType.Client`: sai `SeuJogoClient.exe`.

O passo a passo está em [Setting Up Dedicated Servers](https://dev.epicgames.com/documentation/en-us/unreal-engine/setting-up-dedicated-servers-in-unreal-engine) (aberta em 30/12/2026).

**Antes disso, teste com o editor,** sem compilar servidor nenhum: *Net Mode* em *Play As Client* já sobe um dedicado escondido. Pelo terminal, cada linha em uma janela (conhecimento, não executado aqui):

```bash
UnrealEditor.exe SeuJogo.uproject /Game/Fases/Fase01 -server -log
UnrealEditor.exe SeuJogo.uproject 127.0.0.1 -game -windowed -resx=800 -resy=450 -PktLag=100 -PktLoss=5
```

No dedicado não há tela, som nem jogador local. `GetFirstPlayerController()` devolve um cliente qualquer, ou nulo, e um Widget criado no `BeginPlay` de um ator quebra. Separe com `IsNetMode(NM_DedicatedServer)`.

## Conferir

- Abra uma sala, volte ao menu e abra outra. Se a segunda falhar, a primeira não foi destruída.
- Feche à força o jogo de quem hospeda. Em alguns segundos os outros estão no menu, com o motivo na tela, e conseguem entrar em outra sala.
- Aceite um convite com o jogo parado no menu, e outro no meio de uma partida.
- Troque de fase com três jogadores em *Standalone Game*: ninguém vê a tela de conectar, e o placar continua.

## Só na Unreal

- **`OnNetworkFailure` também toca em quem hospeda,** quando um convidado cai. Sem o teste de `NM_ListenServer` e `NM_DedicatedServer`, a queda de um fecha a sala de todos (conhecimento).
- **Hospedar sem `listen`:** a fase abre, a sala aparece na busca, e ninguém entra.
- **Entrar na sessão não leva ao jogo.** `OnJoinSessionComplete` só diz que há vaga. Quem viaja é `ClientTravel`, com o endereço de `GetResolvedConnectString`.
- **Duas instâncias do Steam no mesmo computador** usam a mesma conta: a segunda não vê a sala da primeira.
- **Versões diferentes do jogo não se enxergam na busca,** por causa do `BuildUniqueId` da sala. Para testar, todos usam o mesmo pacote.
