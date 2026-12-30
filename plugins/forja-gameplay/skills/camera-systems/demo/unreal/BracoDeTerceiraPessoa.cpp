// trecho: braco-corpo
#include "BracoDeTerceiraPessoa.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"

UBracoDeTerceiraPessoa::UBracoDeTerceiraPessoa()
{
    TargetArmLength = 400.f;
    ProbeSize = 25.f;               // cm: passa do canto do plano próximo, que fica a 15 cm
    bUsePawnControlRotation = true;
    bEnableCameraLag = false;       // quem atrasa é Centro
}

void UBracoDeTerceiraPessoa::UpdateDesiredArmLocation(bool bDoTrace, bool bDoLocationLag, bool bDoRotationLag, float DeltaTime)
{
    const ACharacter* Dono = Cast<ACharacter>(GetOwner());
    const bool bNoChao = !Dono || Dono->GetCharacterMovement()->IsMovingOnGround();
    const FVector Origem = GetComponentLocation();
    // O atraso entra na ponta do braço. A esfera que procura parede continua saindo do personagem: ao dobrar uma quina, o ponto atrasado estaria dentro dela.
    SocketOffset = Ombro + GetTargetRotation().UnrotateVector(Centro.Passo(Origem, bNoChao, DeltaTime) - Origem);
    Super::UpdateDesiredArmLocation(bDoTrace, bDoLocationLag, bDoRotationLag, DeltaTime);
}

FVector UBracoDeTerceiraPessoa::BlendLocations(const FVector& DesiredArmLocation, const FVector& TraceHitLocation, bool bHitSomething, float DeltaTime)
{
    const FVector Origem = GetComponentLocation() + TargetOffset, Ate = DesiredArmLocation - Origem;
    const double Livre = bHitSomething ? FVector::Dist(TraceHitLocation, Origem) : Ate.Size();
    return Origem + Ate.GetSafeNormal() * Braco.Passo(Ate.Size(), Livre, DeltaTime);
}
// fim: braco-corpo
