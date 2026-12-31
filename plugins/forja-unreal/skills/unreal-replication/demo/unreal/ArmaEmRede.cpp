// trecho: arma-corpo
#include "ArmaEmRede.h"
#include "Engine/World.h"
#include "GameFramework/DamageType.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/GameplayStatics.h"
#include "Net/UnrealNetwork.h"
#include "Relogio.h"
#include "TimerManager.h"
#include "VidaEmRede.h"

DEFINE_LOG_CATEGORY_STATIC(LogArmaEmRede, Log, All);

UArmaEmRede::UArmaEmRede() { SetIsReplicatedByDefault(true); }

void UArmaEmRede::BeginPlay()
{
    Super::BeginPlay();
    if (GetOwner()->HasAuthority()) { EncherPente(); }
    NaMao.Intervalo = Regras.Cadencia.Intervalo = 1. / TirosPorSegundo; // a mesma conta dos dois lados
}

void UArmaEmRede::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME_CONDITION(UArmaEmRede, Balas, COND_OwnerOnly);
}

// ECC_Pawn, e não ECC_Visibility: o tiro precisa parar na cápsula. A malha do personagem ignora os dois, e no servidor dedicado ela nem se mexe.
FHitResult UArmaEmRede::Tracar(const FVector& De, const FVector& Ate) const
{
    FHitResult Toque;
    if (!GetWorld()->LineTraceSingleByChannel(Toque, De, Ate, ECC_Pawn, FCollisionQueryParams(TEXT("Arma"), false, GetOwner()))) { Toque.ImpactPoint = Ate; }
    return Toque;
}

FHitResult UArmaEmRede::Acertar(const FVector& De, const FVector& Ate, double Viu) const { return Tracar(De, Ate); }

void UArmaEmRede::Atirar()
{
    const APawn* Corpo = Cast<APawn>(GetOwner());
    const APlayerController* Controle = Corpo ? Corpo->GetController<APlayerController>() : nullptr;
    const double Agora = GetWorld()->GetTimeSeconds();
    if (!Controle || !Controle->IsLocalController() || Balas <= 0 || Agora < ProntaEm || UVidaEmRede::Morto(Corpo) || !NaMao.Passa(Agora)) { return; }

    // A mira está no centro da câmera, e a bala sai dos olhos do corpo: ache o ponto na tela e atire nele.
    FVector Camera = FVector::ZeroVector; FRotator Giro = FRotator::ZeroRotator;
    Controle->GetPlayerViewPoint(Camera, Giro);
    const FVector Frente = Giro.Vector(), Olhos = Corpo->GetPawnViewLocation();
    const FVector Inicio = Camera + Frente * FMath::Max(0., (Olhos - Camera) | Frente); // em terceira pessoa, pula o que está atrás do corpo
    const FVector Ponto = Tracar(Inicio, Inicio + Frente * Regras.Alcance).ImpactPoint;
    FVector Direcao = (Ponto - Olhos).GetSafeNormal();
    if (Direcao.IsZero()) { Direcao = Frente; }

    AoDisparar.Broadcast(Olhos, Tracar(Olhos, Olhos + Direcao * Regras.Alcance).ImpactPoint); // já, sem esperar a rede: só aparência
    ServerAtirar(Olhos, Direcao, RelogioDoServidor(GetWorld()));
}

// Falso derruba a conexão. Só recuse aqui o que um jogo sem alteração nunca manda; ping ruim se resolve em _Implementation.
bool UArmaEmRede::ServerAtirar_Validate(const FVector_NetQuantize& Origem, const FVector_NetQuantizeNormal& Direcao, double Viu) { return Direcao.SizeSquared() > 0.5; }

void UArmaEmRede::ServerAtirar_Implementation(const FVector_NetQuantize& Origem, const FVector_NetQuantizeNormal& Direcao, double Viu)
{
    const APawn* Corpo = Cast<APawn>(GetOwner());
    if (!Corpo || Balas <= 0 || UVidaEmRede::Morto(Corpo) || GetWorld()->GetTimerManager().IsTimerActive(Recarga)) { return; }
    const FCorpoNoServidor NoServidor{Corpo->GetPawnViewLocation(), Corpo->GetControlRotation().Vector(), Corpo->GetVelocity()};
    const ERecusaDeTiro Recusa = Regras.Julgar({Origem, Direcao}, NoServidor, GetWorld()->GetTimeSeconds());
    if (Recusa != ERecusaDeTiro::Nenhuma || Tracar(NoServidor.Olhos, Origem).bBlockingHit) // a origem pedida pode estar do outro lado da parede
    {
        UE_LOG(LogArmaEmRede, Verbose, TEXT("%s: tiro recusado, motivo %d"), *Corpo->GetName(), static_cast<int32>(Recusa));
        return;
    }
    Balas--;
    const FHitResult Toque = Acertar(Origem, Origem + Direcao.GetSafeNormal() * Regras.Alcance, Viu);
    if (AActor* Alvo = Toque.GetActor()) { UGameplayStatics::ApplyPointDamage(Alvo, Dano, Direcao, Toque, Corpo->GetController(), GetOwner(), UDamageType::StaticClass()); }
    MulticastDisparo(Origem, Toque.ImpactPoint);
}

void UArmaEmRede::Recarregar()
{
    const double Agora = GetWorld()->GetTimeSeconds();
    if (Balas >= Pente || Agora < ProntaEm) { return; } // martelar a tecla não enche a fila de RPC confiável
    ProntaEm = Agora + TempoDeRecarga;
    ServerRecarregar();
}

void UArmaEmRede::ServerRecarregar_Implementation()
{
    FTimerManager& Relogios = GetWorld()->GetTimerManager();
    if (Balas >= Pente || UVidaEmRede::Morto(GetOwner()) || Relogios.IsTimerActive(Recarga)) { return; }
    Relogios.SetTimer(Recarga, this, &UArmaEmRede::EncherPente, FMath::Max(0.01f, TempoDeRecarga));
}

void UArmaEmRede::MulticastDisparo_Implementation(const FVector_NetQuantize& De, const FVector_NetQuantize& Ate)
{
    const APawn* Corpo = Cast<APawn>(GetOwner());
    if (Corpo && !Corpo->IsLocallyControlled() && !Corpo->IsNetMode(NM_DedicatedServer)) { AoDisparar.Broadcast(De, Ate); } // quem atirou já viu
}
// fim: arma-corpo
