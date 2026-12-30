// trecho: corpo
#include "InimigoPatrulheiro.h"
#include "Components/CapsuleComponent.h"
#include "ControladorDoInimigo.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Net/UnrealNetwork.h"

AInimigoPatrulheiro::AInimigoPatrulheiro()
{
    AIControllerClass = AControladorDoInimigo::StaticClass();
    AutoPossessAI = EAutoPossessAI::PlacedInWorldOrSpawned; // de fábrica, só quem já está na fase ganha controlador
    bUseControllerRotationYaw = false;
    GetCharacterMovement()->bOrientRotationToMovement = true;
    GetCharacterMovement()->RotationRate = FRotator(0., 720., 0.); // graus/s
}

float AInimigoPatrulheiro::TakeDamage(float Quanto, FDamageEvent const& Evento, AController* Autor, AActor* Causador)
{
    const float Levou = Super::TakeDamage(Quanto, Evento, Autor, Causador);
    if (Levou <= 0.f || Vida <= 0.f) { return Levou; }
    Vida -= Levou;
    AControladorDoInimigo* Mente = Cast<AControladorDoInimigo>(GetController());
    const APawn* Atirador = Autor ? Autor->GetPawn() : nullptr; // quem atirou, e não a bala
    if (Vida > 0.f)
    {
        if (Mente && (Atirador || Causador)) { Mente->Ferir(Atirador ? Atirador->GetNavAgentLocation() : Causador->GetActorLocation()); }
        return Levou;
    }
    if (Mente) { Mente->Morrer(); }
    GetCharacterMovement()->SetMovementMode(MOVE_None);                         // sem isto, o corpo sem colisão cai pelo chão
    GetCapsuleComponent()->SetCollisionEnabled(ECollisionEnabled::NoCollision); // o morto não empurra nem bloqueia os outros
    SetLifeSpan(10.f);
    return Levou;
}

void AInimigoPatrulheiro::Mostrar(EEstadoDoInimigo Novo) { Estado = Novo; OnRep_Estado(); } // a engine só chama OnRep nos clientes
void AInimigoPatrulheiro::OnRep_Estado() { AoMudarEstado(Estado); }

void AInimigoPatrulheiro::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(AInimigoPatrulheiro, Estado);
}
// fim: corpo
