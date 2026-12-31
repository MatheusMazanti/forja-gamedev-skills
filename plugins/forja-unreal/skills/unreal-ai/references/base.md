# Sentidos, times, memória e golpe

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9.

| Arquivo | O que faz |
|---|---|
| `PersonagemComTime.h` | classe mãe do jogador e dos inimigos: diz o time |
| `MemoriaDoAlvo.h` | transforma "vi" e "não vi" em nada, suspeita ou certeza, com tempo |
| `GolpeComAviso.h` | aviso, golpe e descanso, com direção travada |
| `ComponenteDeGolpe.h` e `.cpp` | executa o golpe no corpo: gira, toca a montage, dá o dano |
| `ControladorComSentidos.h` e `.cpp` | configura o *AI Perception*, resume tudo em cinco campos e troca entre andar e correr |

Copie os sete para `Source/<SeuJogo>/`. No `<SeuJogo>.Build.cs`: `Core`, `CoreUObject`, `Engine`, `AIModule`, `NavigationSystem` e `GameplayTasks`. A memória e o golpe são testados em [demo/unreal/SentidosTestes.cpp](../demo/unreal/SentidosTestes.cpp), a 30, 60 e 144 quadros por segundo.

## Times

O *AI Perception* pergunta ao corpo de quem foi visto qual é o time dele. Ator que não responde é neutro.

```cpp demo/unreal/PersonagemComTime.h#time
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "GenericTeamAgentInterface.h"
#include "PersonagemComTime.generated.h"

/** Jogador e inimigos descendem daqui. Quem não diz o time conta como neutro, e a visão abaixo ignora neutros. */
UCLASS()
class APersonagemComTime : public ACharacter, public IGenericTeamAgentInterface
{
    GENERATED_BODY()
public:
    virtual void SetGenericTeamId(const FGenericTeamId& Novo) override { Time = Novo.GetId(); }
    virtual FGenericTeamId GetGenericTeamId() const override { return FGenericTeamId(Time); }

    UPROPERTY(EditAnywhere, Category = "Time") uint8 Time = 1; // 0 no Blueprint do jogador, 1 no dos inimigos. Números diferentes são inimigos entre si
};
```

Troque a classe mãe do personagem do jogador e dos inimigos por esta. Se já existe uma classe sua no lugar, acrescente a ela a interface, as duas funções e o campo. De fábrica, números diferentes são hostis entre si. Para alianças, registre a sua regra uma vez, no início do jogo, com `FGenericTeamId::SetAttitudeSolver`.

## A memória

```cpp demo/unreal/MemoriaDoAlvo.h#memoria
#pragma once
#include "CoreMinimal.h"
#include "MemoriaDoAlvo.generated.h"

UENUM(BlueprintType)
enum class EConhecimentoDoAlvo : uint8 { Nada, Suspeita, Certeza };

/** O AI Perception diz "vi" ou "não vi" na hora. Isto põe tempo no meio: notar demora, e esquecer também. */
USTRUCT(BlueprintType)
struct FMemoriaDoAlvo
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, Category = "Memoria") float TempoNotar = 0.6f; // s vendo, até ter certeza; na metade disso, desconfia
    UPROPERTY(EditAnywhere, Category = "Memoria") float Perto = 600.f;     // cm: daqui para dentro ele nota em 0,38 s
    UPROPERTY(EditAnywhere, Category = "Memoria") float Certeza = 3.f;     // s sem ver até a certeza virar suspeita
    UPROPERTY(EditAnywhere, Category = "Memoria") float Suspeita = 10.f;   // s sem estímulo nenhum até esquecer

    /** Uma vez por quadro. Onde e Distancia só contam quando bVe. */
    void Passo(bool bVe, const FVector& Onde, double Distancia, float Dt)
    {
        Medidor = FMath::Clamp(Medidor + (bVe ? Dt / TempoNotar * (Distancia < Perto ? 1.6f : 1.f) : -Dt / 2.f), 0.f, 1.f);
        SemEstimulo += Dt;
        SemCerteza += Dt;
        if (bVe && (bSuspeita || Medidor >= 0.5f)) { bSuspeita = true; UltimoLugar = Onde; SemEstimulo = 0.f; }
        if (bVe && (bCerteza || Medidor >= 1.f)) { bCerteza = true; SemCerteza = 0.f; }
        if (SemCerteza > Certeza) { bCerteza = false; }
        if (SemEstimulo > Suspeita) { bSuspeita = false; }
    }

    /** Barulho: vai conferir, sem saber quem foi. */
    void Ouviu(const FVector& Onde)
    {
        if (bCerteza) { return; } // quem sabe onde o alvo está não troca por um barulho
        bSuspeita = true; UltimoLugar = Onde; SemEstimulo = 0.f;
        Medidor = FMath::Max(Medidor, 0.5f); // já desconfiado, ele nota na metade do tempo
    }

    /** Dano: conta como ver quem bateu, a qualquer distância. */
    void Feriu(const FVector& DeOnde) { bSuspeita = bCerteza = true; UltimoLugar = DeOnde; SemEstimulo = SemCerteza = 0.f; Medidor = 1.f; }

    EConhecimentoDoAlvo Conhecimento() const { return bCerteza ? EConhecimentoDoAlvo::Certeza : bSuspeita ? EConhecimentoDoAlvo::Suspeita : EConhecimentoDoAlvo::Nada; }
    float Alerta() const { return Medidor; } // 0 a 1: mostre com som ou ícone
    FVector Lugar() const { return UltimoLugar; }

private:
    FVector UltimoLugar = FVector::ZeroVector;
    float Medidor = 0.f, SemEstimulo = 0.f, SemCerteza = 0.f;
    bool bCerteza = false, bSuspeita = false;
};
```

## O golpe

```cpp demo/unreal/GolpeComAviso.h#golpe
#pragma once
#include "CoreMinimal.h"
#include "GolpeComAviso.generated.h"

UENUM(BlueprintType)
enum class EFaseDoGolpe : uint8 { Parado, Aviso, Golpe, Descanso };

/** Um golpe que dá para ler e escapar. A direção trava no começo do aviso. Os números são os de enemy-ai. */
USTRUCT(BlueprintType)
struct FGolpeComAviso
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, Category = "Golpe") float Alcance = 180.f; // cm, entre os centros
    UPROPERTY(EditAnywhere, Category = "Golpe") float Arco = 120.f;    // graus, de ponta a ponta
    UPROPERTY(EditAnywhere, Category = "Golpe") float Aviso = 0.45f;   // s
    UPROPERTY(EditAnywhere, Category = "Golpe") float Golpe = 0.15f;   // s
    UPROPERTY(EditAnywhere, Category = "Golpe") float Descanso = 0.9f; // s

    void Comecar(const FVector& De, const FVector& Ate) { Direcao = (Ate - De).GetSafeNormal2D(); Agora = EFaseDoGolpe::Aviso; T = 0.f; }
    void Cancelar() { Agora = EFaseDoGolpe::Parado; }

    /** Devolve true no passo em que o golpe pega. */
    bool Passo(const FVector& De, const FVector& Ate, bool bParede, float Dt)
    {
        T += Dt;
        if (Agora == EFaseDoGolpe::Aviso && T >= Aviso) { Agora = EFaseDoGolpe::Golpe; T = 0.f; return false; }
        if (Agora == EFaseDoGolpe::Descanso && T >= Descanso) { Agora = EFaseDoGolpe::Parado; }
        if (Agora != EFaseDoGolpe::Golpe || T < Golpe) { return false; }
        Agora = EFaseDoGolpe::Descanso;
        T = 0.f;
        return !bParede && FVector::Dist(De, Ate) <= Alcance * 1.1f && NoArco(De, Ate); // distância não basta: rolar para as costas salva
    }

    EFaseDoGolpe Fase() const { return Agora; }
    FVector Frente() const { return Direcao; }

private:
    bool NoArco(const FVector& De, const FVector& Ate) const
    {
        const FVector Rumo = (Ate - De).GetSafeNormal2D();
        return Rumo.IsZero() || FVector::DotProduct(Direcao, Rumo) >= FMath::Cos(FMath::DegreesToRadians(Arco / 2.f));
    }
    FVector Direcao = FVector::ForwardVector;
    EFaseDoGolpe Agora = EFaseDoGolpe::Parado;
    float T = 0.f;
};
```

```cpp demo/unreal/ComponenteDeGolpe.h#cabecalho
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "GolpeComAviso.h"
#include "ComponenteDeGolpe.generated.h"

class UAnimMontage;

/** O corpo executa o golpe. A árvore só manda começar e pergunta se acabou, e por isso serve para Behavior Tree, State Tree e código. */
UCLASS(ClassGroup = "IA", meta = (BlueprintSpawnableComponent))
class UComponenteDeGolpe : public UActorComponent
{
    GENERATED_BODY()
public:
    UComponenteDeGolpe();
    virtual void TickComponent(float Dt, ELevelTick Tipo, FActorComponentTickFunction* Funcao) override;

    /** Falso se ele já está batendo ou não há alvo. */
    bool Comecar(AActor* InAlvo);
    void Cancelar();
    bool Batendo() const { return Golpe.Fase() != EFaseDoGolpe::Parado; }

    UPROPERTY(EditAnywhere, Category = "Golpe") FGolpeComAviso Golpe;
    UPROPERTY(EditAnywhere, Category = "Golpe") float Dano = 10.f;
    UPROPERTY(EditAnywhere, Category = "Golpe") TObjectPtr<UAnimMontage> Animacao; // o preparo precisa durar o Aviso: é o que o jogador lê

private:
    TWeakObjectPtr<AActor> Alvo;
};
```

```cpp demo/unreal/ComponenteDeGolpe.cpp#corpo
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
```

## O controlador

```cpp demo/unreal/ControladorComSentidos.h#cabecalho
#pragma once
#include "CoreMinimal.h"
#include "AIController.h"
#include "MemoriaDoAlvo.h"
#include "Perception/AIPerceptionTypes.h"
#include "ControladorComSentidos.generated.h"

class UAIPerceptionComponent;
class UAISenseConfig_Damage;
class UAISenseConfig_Hearing;
class UAISenseConfig_Sight;
class UBehaviorTree;

/** Junta visão, audição e dano no que a árvore precisa saber. Não decide nada. */
UCLASS()
class AControladorComSentidos : public AAIController
{
    GENERATED_BODY()
public:
    AControladorComSentidos();
    virtual void Tick(float Dt) override;

    /** Vazio se você usa State Tree. */
    UPROPERTY(EditDefaultsOnly, Category = "IA") TObjectPtr<UBehaviorTree> Arvore;
    UPROPERTY(EditDefaultsOnly, Category = "IA") FMemoriaDoAlvo Memoria;
    UPROPERTY(EditDefaultsOnly, Category = "IA") float Andar = 150.f;  // cm/s
    UPROPERTY(EditDefaultsOnly, Category = "IA") float Correr = 400.f; // cm/s, quando tem certeza

    // O que a árvore lê.
    UPROPERTY(BlueprintReadOnly, Category = "IA") EConhecimentoDoAlvo Conhecimento = EConhecimentoDoAlvo::Nada;
    UPROPERTY(BlueprintReadOnly, Category = "IA") TObjectPtr<AActor> Alvo;  // só enquanto ele está à vista: sem isto, a árvore perseguiria através da parede
    UPROPERTY(BlueprintReadOnly, Category = "IA") FVector Lugar = FVector::ZeroVector; // onde viu, ouviu ou apanhou por último
    UPROPERTY(BlueprintReadOnly, Category = "IA") float Alerta = 0.f;       // 0 a 1, para o ícone em cima da cabeça
    UPROPERTY(BlueprintReadOnly, Category = "IA") bool bNoAlcance = false;  // dá para bater agora

protected:
    virtual void BeginPlay() override;
    virtual void OnPossess(APawn* Corpo) override;

    UPROPERTY(VisibleAnywhere, Category = "IA") TObjectPtr<UAIPerceptionComponent> Sentidos;
    UPROPERTY(VisibleAnywhere, Category = "IA") TObjectPtr<UAISenseConfig_Sight> Visao;
    UPROPERTY(VisibleAnywhere, Category = "IA") TObjectPtr<UAISenseConfig_Hearing> Audicao;
    UPROPERTY(VisibleAnywhere, Category = "IA") TObjectPtr<UAISenseConfig_Damage> Dor;

private:
    UFUNCTION() void AoPerceber(AActor* Quem, FAIStimulus Estimulo);
    AActor* MaisPertoNaVista() const;

    TWeakObjectPtr<AActor> Visto;
    float ProximaVista = 0.f;
};
```

```cpp demo/unreal/ControladorComSentidos.cpp#corpo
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
```

## Fazer barulho e avisar do dano

Nenhum dos dois acontece sozinho. O passo, o tiro e a porta avisam o som; o `TakeDamage` do inimigo avisa a dor:

```cpp
#include "Perception/AISense_Damage.h"
#include "Perception/AISense_Hearing.h"

// Na arma, no servidor. Loudness 2 dobra o alcance de quem ouve.
UAISense_Hearing::ReportNoiseEvent(this, GetActorLocation(), 2.f, DonoDaArma);

// No TakeDamage do inimigo, depois do Super. O lugar é o de quem atirou, e não o da bala.
if (const APawn* Atirador = Autor ? Autor->GetPawn() : nullptr)
{
    UAISense_Damage::ReportDamageEvent(this, this, Autor->GetPawn(), Levou, Atirador->GetActorLocation(), GetActorLocation());
}
```

## No editor

1. **Jogador:** Blueprint filho de `PersonagemComTime`, com *Time* 0.
2. **Inimigo:** outro filho, com *Time* 1. Adicione o componente `ComponenteDeGolpe` e escolha a montage em *Animacao*. *Auto Possess AI* em *Placed in World or Spawned*, e *Use Controller Rotation Yaw* desligado. No *Character Movement*, *Orient Rotation to Movement* ligado e *Rotation Rate* Z em 720.
3. **Controlador:** Blueprint filho de `ControladorComSentidos`. Escolha-o em *AI Controller Class* do inimigo. Na Behavior Tree, preencha *Arvore*. Na State Tree, deixe vazio.
4. **Fase:** *Nav Mesh Bounds Volume* cobrindo o chão.

Um inimigo atirador usa o mesmo componente: troque o `ApplyDamage` por um disparo da piscina de `object-pooling`, e mantenha o aviso.

## Conferir no editor

- `EnableGDT` e depois `4` no teclado numérico: o cone tem 12 m, e a esfera verde do último lugar conhecido para quando você se esconde.
- Fique a 10 m, na frente dele, e leia `Conhecimento` no controlador: *Suspeita* em 0,3 s, *Certeza* em 0,6 s.
- Atire de longe, fora da vista: *Suspeita*, com `Lugar` no ponto do tiro.
- Dois inimigos do mesmo time, um na frente do outro: `Alvo` fica vazio nos dois.

## Só na Unreal

- **O time mudou e a visão não percebeu.** Depois de trocar o time em jogo, chame `RequestStimuliListenerUpdate()`.
- **O construtor em C++ e o Blueprint discordam.** Quem mexeu em *Senses Config* no Blueprint guarda o valor dele, e mudar o número em C++ não muda mais nada ali.
- **Em rede,** o controlador e os sentidos só existem no servidor. Para o ícone de alerta aparecer nos clientes, replique o valor pelo personagem. `PlayAnimMontage` no servidor também não chega aos clientes: mande um `NetMulticast`, ou use o *Gameplay Ability System*.
- **Visão custa um raio por par.** Vinte inimigos olhando para um jogador são vinte raios, que a engine espalha pelos quadros. Vinte contra vinte são centenas: diminua o raio de visão, ou desligue o sentido de quem está longe com `SetSenseEnabled`.

Fontes, abertas em 30/12/2026: [AI Perception](https://dev.epicgames.com/documentation/en-us/unreal-engine/ai-perception-in-unreal-engine), [UAISenseConfig_Sight](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/AIModule/UAISenseConfig_Sight), [UAIPerceptionComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/AIModule/UAIPerceptionComponent), [ReportNoiseEvent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/AIModule/UAISense_Hearing), [ReportDamageEvent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/AIModule/UAISense_Damage) e [FGenericTeamId](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/AIModule/FGenericTeamId). O efeito de `Loudness`, a necessidade de avisar o dano e o custo da visão são prática da área.
