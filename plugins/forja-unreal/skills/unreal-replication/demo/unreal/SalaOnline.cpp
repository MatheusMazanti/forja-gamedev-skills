// trecho: sala-corpo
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
// fim: sala-corpo
