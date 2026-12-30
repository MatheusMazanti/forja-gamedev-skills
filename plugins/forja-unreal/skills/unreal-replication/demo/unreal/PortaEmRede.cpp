// trecho: porta-corpo
#include "PortaEmRede.h"
#include "Components/StaticMeshComponent.h"
#include "Net/UnrealNetwork.h"
#include "Relogio.h"

APortaEmRede::APortaEmRede()
{
    PrimaryActorTick.bCanEverTick = true;
    NetDormancy = DORM_Initial; // posta na fase e quase sempre parada: não gasta servidor. Porta criada durante o jogo pede DORM_DormantAll
    RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Batente"));
    Folha = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Folha"));
    Folha->SetupAttachment(RootComponent);
}

void APortaEmRede::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(APortaEmRede, Estado);
}

void APortaEmRede::Usar(APawn* Quem)
{
    FlushNetDormancy(); // antes de mudar, e não depois
    Estado.Virar(RelogioDoServidor(GetWorld()), Duracao);
    OnRep_Estado(); // no servidor, ninguém chama por nós
}

void APortaEmRede::OnRep_Estado() { SetActorTickEnabled(true); }

// Em todas as máquinas: no servidor também, porque é nele que a porta bloqueia a passagem.
void APortaEmRede::Tick(float Dt)
{
    Super::Tick(Dt);
    const double Agora = RelogioDoServidor(GetWorld());
    Folha->SetRelativeRotation(FRotator(0., Angulo * Estado.Abertura(Agora, Duracao), 0.));
    if (Estado.Parou(Agora, Duracao)) { SetActorTickEnabled(false); }
}
// fim: porta-corpo
