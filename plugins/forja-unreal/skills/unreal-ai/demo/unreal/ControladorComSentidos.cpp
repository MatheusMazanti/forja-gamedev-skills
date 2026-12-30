// trecho: corpo
#include "ControladorComSentidos.h"
#include "ComponenteDeGolpe.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Perception/AIPerceptionComponent.h"
#include "Perception/AIPerceptionSystem.h"
#include "Perception/AISense_Damage.h"
#include "Perception/AISense_Hearing.h"
#include "Perception/AISense_Sight.h"
#include "Perception/AISenseConfig_Damage.h"
#include "Perception/AISenseConfig_Hearing.h"
#include "Perception/AISenseConfig_Sight.h"

AControladorComSentidos::AControladorComSentidos()
{
    PrimaryActorTick.bCanEverTick = true;
    Sentidos = CreateDefaultSubobject<UAIPerceptionComponent>(TEXT("Sentidos"));
    SetPerceptionComponent(*Sentidos);

    Visao = CreateDefaultSubobject<UAISenseConfig_Sight>(TEXT("Visao"));
    Visao->SightRadius = 1200.f;
    Visao->LoseSightRadius = 1400.f;             // maior que o primeiro: sem folga, ele pisca entre ver e não ver na borda
    Visao->PeripheralVisionAngleDegrees = 55.f;  // METADE do cone: 55 dá 110 graus
    Visao->DetectionByAffiliation.bDetectEnemies = true;
    Visao->DetectionByAffiliation.bDetectNeutrals = false;
    Visao->DetectionByAffiliation.bDetectFriendlies = false;
    Sentidos->ConfigureSense(*Visao);

    Audicao = CreateDefaultSubobject<UAISenseConfig_Hearing>(TEXT("Audicao"));
    Audicao->HearingRange = 1500.f;              // atravessa parede: som não olha geometria
    Audicao->DetectionByAffiliation.bDetectEnemies = true;
    Audicao->DetectionByAffiliation.bDetectNeutrals = true; // barulho de coisa, sem dono, também conta
    Audicao->DetectionByAffiliation.bDetectFriendlies = false;
    Sentidos->ConfigureSense(*Audicao);

    Dor = CreateDefaultSubobject<UAISenseConfig_Damage>(TEXT("Dor"));
    Sentidos->ConfigureSense(*Dor);
    Sentidos->SetDominantSense(UAISense_Sight::StaticClass());
}

void AControladorComSentidos::BeginPlay()
{
    Super::BeginPlay();
    Sentidos->OnTargetPerceptionUpdated.AddDynamic(this, &AControladorComSentidos::AoPerceber);
}

void AControladorComSentidos::OnPossess(APawn* Corpo)
{
    Super::OnPossess(Corpo);
    SetGenericTeamId(FGenericTeamId::GetTeamIdentifier(Corpo)); // quem pergunta é o controlador, e o time está no corpo
    Sentidos->RequestStimuliListenerUpdate();
    if (Arvore) { RunBehaviorTree(Arvore); }
}

/** Barulho e dano chegam por evento. A visão, por consulta: o evento avisa quando um alvo entra e sai, mas não quem é o mais perto agora. */
void AControladorComSentidos::AoPerceber(AActor* Quem, FAIStimulus Estimulo)
{
    if (!Estimulo.WasSuccessfullySensed()) { return; } // o mesmo evento avisa também quando o estímulo acaba
    const TSubclassOf<UAISense> Sentido = UAIPerceptionSystem::GetSenseClassForStimulus(this, Estimulo);
    if (Sentido == UAISense_Damage::StaticClass()) { Memoria.Feriu(Estimulo.StimulusLocation); }
    if (Sentido == UAISense_Hearing::StaticClass()) { Memoria.Ouviu(Estimulo.StimulusLocation); }
}

AActor* AControladorComSentidos::MaisPertoNaVista() const
{
    TArray<AActor*> Vistos;
    Sentidos->GetCurrentlyPerceivedActors(UAISense_Sight::StaticClass(), Vistos);
    AActor* Melhor = nullptr;
    for (AActor* Um : Vistos) { if (IsValid(Um) && (!Melhor || GetPawn()->GetDistanceTo(Um) < GetPawn()->GetDistanceTo(Melhor))) { Melhor = Um; } }
    return Melhor;
}

void AControladorComSentidos::Tick(float Dt)
{
    Super::Tick(Dt);
    const APawn* Corpo = GetPawn();
    if (!Corpo) { return; }
    ProximaVista -= Dt;
    if (ProximaVista <= 0.f) { ProximaVista = 0.1f; Visto = MaisPertoNaVista(); } // 10 vezes por segundo
    AActor* AVista = Visto.Get();
    const double Distancia = AVista ? Corpo->GetDistanceTo(AVista) : 0.;
    // Os pés, e não o centro do corpo: em um pulo, o centro fica longe demais do navmesh, e o Move To falha.
    const APawn* ComPes = Cast<APawn>(AVista);
    Memoria.Passo(AVista != nullptr, ComPes ? ComPes->GetNavAgentLocation() : AVista ? AVista->GetActorLocation() : FVector::ZeroVector, Distancia, Dt);

    Conhecimento = Memoria.Conhecimento();
    Alerta = Memoria.Alerta();
    Lugar = Memoria.Lugar();
    Alvo = Conhecimento == EConhecimentoDoAlvo::Certeza ? AVista : nullptr;
    const UComponenteDeGolpe* Golpe = Corpo->FindComponentByClass<UComponenteDeGolpe>();
    bNoAlcance = Alvo && Golpe && Distancia <= Golpe->Golpe.Alcance;
    if (const ACharacter* ComPernas = Cast<ACharacter>(Corpo)) { ComPernas->GetCharacterMovement()->MaxWalkSpeed = Conhecimento == EConhecimentoDoAlvo::Certeza ? Correr : Andar; }
}
// fim: corpo
