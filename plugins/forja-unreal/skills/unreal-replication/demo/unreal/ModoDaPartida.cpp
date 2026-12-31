// trecho: modo-corpo
#include "ModoDaPartida.h"
#include "Engine/World.h"
#include "GameFramework/Controller.h"
#include "GameFramework/Pawn.h"
#include "JogadorDaPartida.h"
#include "PersonagemDaPartida.h"
#include "QuadroDaPartida.h"
#include "TimerManager.h"

AModoDaPartida::AModoDaPartida()
{
    DefaultPawnClass = APersonagemDaPartida::StaticClass();
    PlayerStateClass = AJogadorDaPartida::StaticClass();
    GameStateClass = AQuadroDaPartida::StaticClass();
    bUseSeamlessTravel = true; // a fase troca sem ninguém se desconectar
}

void AModoDaPartida::StartPlay()
{
    Super::StartPlay();
    if (AQuadroDaPartida* Quadro = GetGameState<AQuadroDaPartida>()) { Quadro->AcabaEm = Quadro->GetServerWorldTimeSeconds() + Duracao; }
    FTimerHandle Fim;
    GetWorldTimerManager().SetTimer(Fim, this, &AModoDaPartida::Acabou, Duracao);
}

void AModoDaPartida::Morreu(AController* Morto, AController* Quem)
{
    if (!Morto) { return; }
    if (AJogadorDaPartida* Dele = Morto->GetPlayerState<AJogadorDaPartida>()) { Dele->ContarMorte(); }
    AJogadorDaPartida* DoOutro = Quem && Quem != Morto ? Quem->GetPlayerState<AJogadorDaPartida>() : nullptr;
    if (DoOutro) { DoOutro->ContarAbate(); }
    if (APawn* Corpo = Morto->GetPawn()) { Corpo->SetLifeSpan(8.f); } // o corpo fica no chão um pouco, e some em todas as máquinas
    if (!Morto->IsPlayerController()) { return; }
    FTimerHandle Volta; // o ponteiro fraco é de propósito: a pessoa pode sair do jogo antes de renascer
    GetWorldTimerManager().SetTimer(Volta, FTimerDelegate::CreateUObject(this, &AModoDaPartida::Renascer, TWeakObjectPtr<AController>(Morto)), FMath::Max(0.01f, EsperaParaRenascer)); // com tempo zero, SetTimer não agenda nada
}

void AModoDaPartida::Renascer(TWeakObjectPtr<AController> Quem)
{
    if (AController* Controle = Quem.Get())
    {
        Controle->UnPossess(); // com o corpo velho ainda preso ao controle, a engine não cria outro
        RestartPlayer(Controle);
    }
}

void AModoDaPartida::Acabou()
{
    if (!ProximaFase.IsEmpty()) { GetWorld()->ServerTravel(ProximaFase + TEXT("?listen")); }
}
// fim: modo-corpo
