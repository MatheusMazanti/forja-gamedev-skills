// trecho: corpo
#include "ComponenteDeGolpe.h"
#include "Engine/World.h"
#include "GameFramework/Character.h"
#include "GameFramework/DamageType.h"
#include "Kismet/GameplayStatics.h"

UComponenteDeGolpe::UComponenteDeGolpe()
{
    PrimaryComponentTick.bCanEverTick = true;
    PrimaryComponentTick.bStartWithTickEnabled = false; // só gasta quando está batendo
}

bool UComponenteDeGolpe::Comecar(AActor* InAlvo)
{
    if (!InAlvo || Batendo()) { return false; }
    Alvo = InAlvo;
    Golpe.Comecar(GetOwner()->GetActorLocation(), InAlvo->GetActorLocation());
    if (ACharacter* Corpo = Cast<ACharacter>(GetOwner()); Corpo && Animacao) { Corpo->PlayAnimMontage(Animacao); }
    SetComponentTickEnabled(true);
    return true;
}

void UComponenteDeGolpe::Cancelar()
{
    if (!Batendo()) { return; }
    Golpe.Cancelar();
    if (ACharacter* Corpo = Cast<ACharacter>(GetOwner()); Corpo && Animacao) { Corpo->StopAnimMontage(Animacao); }
    SetComponentTickEnabled(false);
}

void UComponenteDeGolpe::TickComponent(float Dt, ELevelTick Tipo, FActorComponentTickFunction* Funcao)
{
    Super::TickComponent(Dt, Tipo, Funcao);
    AActor* Dono = GetOwner();
    AActor* Quem = Alvo.Get();
    const FVector De = Dono->GetActorLocation(), Ate = Quem ? Quem->GetActorLocation() : De;
    FHitResult Batida;
    FCollisionQueryParams Fora;
    Fora.AddIgnoredActor(Dono);
    Fora.AddIgnoredActor(Quem);
    const bool bParede = !Quem || GetWorld()->LineTraceSingleByChannel(Batida, De, Ate, ECC_Visibility, Fora);
    const bool bPegou = Golpe.Passo(De, Ate, bParede, Dt);

    const double Giro = Dono->GetActorRotation().Yaw, Falta = FMath::FindDeltaAngleDegrees(Giro, Golpe.Frente().Rotation().Yaw);
    Dono->SetActorRotation(FRotator(0., Giro + FMath::Clamp(Falta, -720. * Dt, 720. * Dt), 0.)); // meia-volta em 0,25 s, antes do fim do aviso
    if (!Batendo()) { SetComponentTickEnabled(false); }
    if (bPegou) { UGameplayStatics::ApplyDamage(Quem, Dano, Dono->GetInstigatorController(), Dono, UDamageType::StaticClass()); }
}
// fim: corpo
