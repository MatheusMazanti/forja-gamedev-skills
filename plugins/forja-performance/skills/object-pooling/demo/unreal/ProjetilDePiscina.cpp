// trecho: corpo
#include "ProjetilDePiscina.h"
#include "Components/SphereComponent.h"
#include "GameFramework/DamageType.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/ProjectileMovementComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Net/UnrealNetwork.h"
#include "NiagaraFunctionLibrary.h"
#include "NiagaraSystem.h"
#include "PiscinaDeProjeteis.h"

AProjetilDePiscina::AProjetilDePiscina()
{
    PrimaryActorTick.bCanEverTick = true;
    Esfera = CreateDefaultSubobject<USphereComponent>(TEXT("Esfera"));
    Esfera->InitSphereRadius(5.f);
    Esfera->SetCollisionProfileName(TEXT("BlockAllDynamic")); // troque no Blueprint pelo perfil Projetil
    RootComponent = Esfera;
    Movimento = CreateDefaultSubobject<UProjectileMovementComponent>(TEXT("Movimento"));
    Movimento->ProjectileGravityScale = 0.f;
    Movimento->bRotationFollowsVelocity = true;
}

void AProjetilDePiscina::BeginPlay()
{
    Super::BeginPlay();
    Esfera->OnComponentHit.AddDynamic(this, &AProjetilDePiscina::AoBater); // uma vez só: em Acordar, o dano dobraria a cada reuso
    OnRep_Voo(); // nasce guardado, também no cliente
}

void AProjetilDePiscina::Acordar(const FVector& Onde, const FRotator& Giro, APawn* QuemAtirou)
{
    SetInstigator(QuemAtirou);
    Voo.Onde = Onde;
    Voo.Giro = Giro;
    Voo.Vez++;
    Voo.bNoAr = true;
    OnRep_Voo(); // a engine só chama sozinha nos clientes
    ForceNetUpdate();
}

void AProjetilDePiscina::Guardar()
{
    Voo.bNoAr = false;
    OnRep_Voo();
    ForceNetUpdate();
}

/** Liga ou desliga tudo de uma vez: desenho, colisão, Tick do ator e Tick do movimento. */
void AProjetilDePiscina::OnRep_Voo()
{
    SetActorHiddenInGame(!Voo.bNoAr);
    SetActorEnableCollision(false); // desligada durante o salto de um lugar para o outro
    SetActorTickEnabled(Voo.bNoAr);
    if (!Voo.bNoAr)
    {
        Movimento->StopMovementImmediately();
        Movimento->SetComponentTickEnabled(false);
        AoGuardar();
        return;
    }
    Esfera->ClearMoveIgnoreActors(); // senão ele atravessa para sempre quem atirou na vida passada
    if (APawn* Dono = GetInstigator()) { Esfera->IgnoreActorWhenMoving(Dono, true); }
    SetActorLocationAndRotation(Voo.Onde, Voo.Giro, false, nullptr, ETeleportType::ResetPhysics);
    Movimento->SetUpdatedComponent(Esfera); // ao bater, a engine solta a esfera do movimento: sem isto, o segundo tiro fica parado no ar
    Movimento->Velocity = Voo.Giro.Vector() * Velocidade; // InitialSpeed só vale na primeira vida
    Movimento->SetComponentTickEnabled(true);
    SetActorEnableCollision(true);
    Resta = Vida;
    AoNascer();
}

void AProjetilDePiscina::Tick(float Dt)
{
    Super::Tick(Dt);
    Resta -= Dt; // e não SetLifeSpan, que destrói o ator, nem um timer na arma, que devolveria a vida seguinte
    if (Resta <= 0.f && HasAuthority()) { Devolver(); }
}

void AProjetilDePiscina::AoBater(UPrimitiveComponent* Meu, AActor* Outro, UPrimitiveComponent* CorpoDoOutro, FVector Impulso, const FHitResult& Batida)
{
    if (!Voo.bNoAr) { return; } // dois alvos no mesmo passo
    if (Impacto) { UNiagaraFunctionLibrary::SpawnSystemAtLocation(this, Impacto, Batida.ImpactPoint, Batida.ImpactNormal.Rotation(), FVector(1.), true, true, ENCPoolMethod::AutoRelease); }
    if (!HasAuthority()) { SetActorHiddenInGame(true); return; } // no cliente, some na hora; o dano é do servidor
    if (Dona.IsValid()) { Dona->Prender(this); } // o dano pode disparar um revide: com a piscina cheia, ele levaria este mesmo projétil
    if (Outro && Dano > 0.f) { UGameplayStatics::ApplyDamage(Outro, Dano, GetInstigatorController(), this, UDamageType::StaticClass()); }
    Devolver();
}

void AProjetilDePiscina::Devolver()
{
    if (Dona.IsValid()) { Dona->Devolver(this); } else { Destroy(); } // sem piscina, o projétil ainda serve
}

void AProjetilDePiscina::EndPlay(const EEndPlayReason::Type Motivo)
{
    if (Dona.IsValid()) { Dona->Esquecer(this); } // alguém o destruiu em vez de devolver: a vaga volta
    Super::EndPlay(Motivo);
}

void AProjetilDePiscina::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(AProjetilDePiscina, Voo);
}
// fim: corpo
