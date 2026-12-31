// trecho: corpo
#include "ControladorPerseguidor.h"
#include "GameFramework/Pawn.h"
#include "NavigationData.h"

AControladorPerseguidor::AControladorPerseguidor(const FObjectInitializer& Inicializador) : Super(Inicializador) { PrimaryActorTick.bCanEverTick = true; }

void AControladorPerseguidor::OnPossess(APawn* Corpo)
{
    Super::OnPossess(Corpo);
    static int32 Criados = 0;
    Percurso.Comecar(Criados++);
    bParcial = bSemCaminho = false;
}

void AControladorPerseguidor::Tick(float Dt)
{
    Super::Tick(Dt);
    const APawn* Corpo = GetPawn();
    if (!Alvo || !Corpo) { return; }
    const APawn* AlvoComPes = Cast<APawn>(Alvo);

    const FNavPathSharedPtr Caminho = GetPathFollowingComponent()->GetPath();
    if (Caminho.IsValid()) { Fim = Caminho->GetEndLocation(); bParcial = Caminho->IsPartial(); } // lido todo quadro: quando o navmesh muda, a engine refaz o caminho sozinha

    FLeituraDoPercurso L;
    L.Pes = Corpo->GetNavAgentLocation(); // e não GetActorLocation: o centro da cápsula fica a quase 1 m do chão
    L.Alvo = AlvoComPes ? AlvoComPes->GetNavAgentLocation() : Alvo->GetActorLocation();
    L.Fim = Fim;
    L.bParcial = bParcial;
    L.bSemCaminho = bSemCaminho;
    if (Percurso.Passo(L, Dt))
    {
        FAIMoveRequest Ordem(L.Alvo);
        Ordem.SetAcceptanceRadius(Percurso.Chegada - 10.f).SetReachTestIncludesAgentRadius(false); // para um pouco antes da borda, e não em cima dela
        const FPathFollowingRequestResult Resposta = MoveTo(Ordem);
        bSemCaminho = Resposta.Code == EPathFollowingRequestResult::Failed;
        if (Resposta.Code == EPathFollowingRequestResult::AlreadyAtGoal) { Fim = L.Alvo; bParcial = false; }
    }
    const bool bParar = Situacao() == ESituacaoDoPercurso::Chegou || Situacao() == ESituacaoDoPercurso::SemAcesso;
    if (bParar && GetMoveStatus() != EPathFollowingStatus::Idle) { StopMovement(); }
}
// fim: corpo
