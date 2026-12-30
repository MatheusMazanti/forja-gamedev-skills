// trecho: corpo
#include "ControladorDoInimigo.h"
#include "DrawDebugHelpers.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/DamageType.h"
#include "GruposDeInimigos.h"
#include "InimigoPatrulheiro.h"
#include "Kismet/GameplayStatics.h"

void AControladorDoInimigo::OnPossess(APawn* Corpo)
{
    Super::OnPossess(Corpo);
    Inimigo = Cast<AInimigoPatrulheiro>(Corpo);
    if (!Inimigo) { return; }
    TArray<FVector> Rota;
    for (const TObjectPtr<AActor>& Ponto : Inimigo->Patrulha) { if (Ponto) { Rota.Add(Ponto->GetActorLocation()); } }
    if (Rota.IsEmpty()) { Rota.Add(Inimigo->GetNavAgentLocation()); }
    Cerebro.Comecar(Inimigo->Ajuste, GetWorld()->GetSubsystem<UGruposDeInimigos>()->Vez(Inimigo->Grupo, Inimigo->AtacamJuntos), Rota);
    ProximaVista = static_cast<float>(GetUniqueID() % 10) * 0.01f; // espalha os raios do grupo por quadros diferentes
    TrocasVistas = 0;
    bPediu = false;
    bParede = true; // até o primeiro raio, ele não vê nada
}

void AControladorDoInimigo::OnUnPossess()
{
    Cerebro.Sair(); // foi destruído ou trocou de dono: a vez volta na hora
    Inimigo = nullptr;
    Super::OnUnPossess();
}

APawn* AControladorDoInimigo::EscolherAlvo() const { return UGameplayStatics::GetPlayerPawn(this, 0); }

void AControladorDoInimigo::Tick(float Dt)
{
    Super::Tick(Dt);
    if (!Inimigo || Cerebro.Estado() == EEstadoDoInimigo::Morto) { return; }
    APawn* Alvo = EscolherAlvo();
    ProximaVista -= Dt;
    if (ProximaVista <= 0.f) { ProximaVista = 0.1f; bParede = !Alvo || !LineOfSightTo(Alvo); } // 10 vezes por segundo; o resto roda todo quadro

    FSentidosDoInimigo S;
    // Os pés dos dois, e não o centro: quando o jogador pula, o centro dele fica longe demais do navmesh, e o MoveTo falha.
    S.Posicao = Inimigo->GetNavAgentLocation();
    S.Frente = Inimigo->GetActorForwardVector();
    S.Jogador = Alvo ? Alvo->GetNavAgentLocation() : S.Posicao;
    S.bParede = bParede || !Alvo;
    S.bChegou = bPediu && Pedido == Cerebro.Destino() && GetMoveStatus() == EPathFollowingStatus::Idle;
    Cerebro.Passo(S, Dt);
    Mostrar();
    if (Cerebro.Acertou() && Alvo) { UGameplayStatics::ApplyDamage(Alvo, Inimigo->Dano, this, Inimigo, UDamageType::StaticClass()); }
    if (!Inimigo || Cerebro.Estado() == EEstadoDoInimigo::Morto) { return; } // o próprio golpe pode matá-lo, com dano de volta
    Mover(Dt);
    if (Inimigo->bDesenhar) { Desenhar(Alvo); }
}

void AControladorDoInimigo::Mover(float Dt)
{
    ProximoPedido -= Dt;
    const bool bParado = GetMoveStatus() == EPathFollowingStatus::Idle;
    if (Cerebro.Velocidade() <= 0.f)
    {
        if (!bParado) { StopMovement(); bPediu = false; } // para na hora: sem isto ele desliza durante o aviso
        if (Cerebro.Encara())
        {
            const double Giro = Inimigo->GetActorRotation().Yaw, Falta = FMath::FindDeltaAngleDegrees(Giro, Cerebro.Frente().Rotation().Yaw);
            Inimigo->SetActorRotation(FRotator(0., Giro + FMath::Clamp(Falta, -720. * Dt, 720. * Dt), 0.)); // meia-volta em 0,25 s, antes do fim do aviso
        }
        return;
    }
    Inimigo->GetCharacterMovement()->MaxWalkSpeed = Cerebro.Velocidade();
    const bool bInsiste = bParado && Cerebro.Estado() == EEstadoDoInimigo::Perseguir; // esbarrou em outro inimigo e a engine desistiu do caminho
    if (ProximoPedido > 0.f || (bPediu && Pedido == Cerebro.Destino() && !bInsiste)) { return; }
    ProximoPedido = 0.2f; // no máximo 5 caminhos por segundo, mesmo com o jogador correndo
    Pedido = Cerebro.Destino();
    bPediu = true;
    FAIMoveRequest Ordem(Pedido);
    Ordem.SetAcceptanceRadius(20.f).SetReachTestIncludesAgentRadius(false);
    if (MoveTo(Ordem).Code == EPathFollowingRequestResult::Failed && !bAvisou)
    {
        bAvisou = true;
        UE_LOG(LogTemp, Warning, TEXT("%s: sem caminho. Falta Nav Mesh Bounds Volume, o ponto está fora do verde (tecla P), ou o alvo está no ar"), *Inimigo->GetName());
    }
}

void AControladorDoInimigo::Morrer()
{
    Cerebro.Morrer();
    StopMovement();
    Mostrar();
}

void AControladorDoInimigo::Mostrar()
{
    if (Cerebro.Trocas() == TrocasVistas || !Inimigo) { return; }
    TrocasVistas = Cerebro.Trocas();
    Inimigo->Mostrar(Cerebro.Estado());
}

void AControladorDoInimigo::Desenhar(const APawn* Alvo) const
{
#if ENABLE_DRAW_DEBUG
    const FVector Aqui = Inimigo->GetActorLocation();
    const FAjusteDoInimigo& A = Inimigo->Ajuste;
    const auto Leque = [&](float Raio, float Graus, const FColor& Cor)
    {
        FVector Antes = Aqui;
        for (int32 i = 0; i <= 12; i++)
        {
            const FRotator Lado(0., Inimigo->GetActorRotation().Yaw + Graus * (i / 12.f - 0.5f), 0.);
            const FVector Ponta = Aqui + Lado.Vector() * Raio;
            DrawDebugLine(GetWorld(), Antes, Ponta, Cor);
            Antes = Ponta;
        }
        DrawDebugLine(GetWorld(), Antes, Aqui, Cor);
    };
    Leque(A.Visao, A.Cone, FColor::Yellow);
    Leque(A.Alcance, A.Arco, FColor::Red);
    if (Alvo) { DrawDebugLine(GetWorld(), Aqui, Alvo->GetActorLocation(), bParede ? FColor::Black : FColor::Green); }
#endif
}
// fim: corpo
