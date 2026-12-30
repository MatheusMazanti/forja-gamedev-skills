// trecho: personagem-corpo
#include "PersonagemDaPartida.h"
#include "ArmaEmRede.h"
#include "Components/CapsuleComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "MaosEmRede.h"
#include "VidaEmRede.h"

APersonagemDaPartida::APersonagemDaPartida()
{
    Vida = CreateDefaultSubobject<UVidaEmRede>(TEXT("Vida"));
    Arma = CreateDefaultSubobject<UArmaEmRede>(TEXT("Arma"));
    Maos = CreateDefaultSubobject<UMaosEmRede>(TEXT("Maos"));
}

void APersonagemDaPartida::BeginPlay()
{
    Super::BeginPlay();
    Vida->AoMudar.AddDynamic(this, &APersonagemDaPartida::AoMudarVida);
    if (UVidaEmRede::Morto(this)) { Cair(); } // quem entra agora recebe a vida antes do BeginPlay, e perderia o aviso
}

void APersonagemDaPartida::AoMudarVida(float Agora, float Antes)
{
    if (FRegraDeVida::MorreuAgora(Antes, Agora)) { Cair(); }
}

// Roda em cada máquina, com a física de cada uma: os corpos caem parecidos, e não iguais.
void APersonagemDaPartida::Cair()
{
    GetCharacterMovement()->DisableMovement();
    GetCapsuleComponent()->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    GetMesh()->SetCollisionProfileName(TEXT("Ragdoll"));
    GetMesh()->SetSimulatePhysics(true); // a malha precisa de um Physics Asset
}
// fim: personagem-corpo
