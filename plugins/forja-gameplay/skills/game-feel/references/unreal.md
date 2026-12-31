# Game feel na Unreal

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9.

| Arquivo | Para quê | Onde vai |
|---|---|---|
| `ContasDoImpacto.h` | os números e as contas | testado |
| `ImpactoNoMundo` | o evento único e o único dono do tempo | nasce sozinho, um por mundo |
| `TremorDaCamera` | tremor por trauma | entra sozinho na câmera de cada jogador |
| `AlvoDeImpacto` | esmagar e esticar | componente em quem apanha |

O teste, [ImpactoTestes.cpp](../demo/unreal/ImpactoTestes.cpp), imita a ordem dos quadros e chega à tabela da skill, com 1 unidade valendo 100 cm: 0,06 s de pausa no nível médio e 0,13 s no forte, com o alvo em 85% e 73% da altura. No *Session Frontend*, é `Forja.Impacto`. No `Build.cs`, bastam `Core`, `CoreUObject` e `Engine`.

## O que cada escala de tempo segura

| | `SetGlobalTimeDilation(0,05)` | `Ator->CustomTimeDilation = 0,05` |
|---|---|---|
| `DeltaTime` do `Tick`, animação e movimento | do mundo inteiro | só daquele ator e dos componentes dele |
| Física (*Chaos*) | anda a 5% | não muda: a caixa que ele empurrou continua voando |
| `FTimerManager` e *Delay* do Blueprint | andam a 5% | não mudam |
| Partículas do Niagara | andam a 5% | só as que estão em um componente do ator |
| *Camera Shake* e câmera | andam a 5% | não mudam |
| Som | não muda | não muda |
| Interface (UMG) | não muda | não muda |

- **Golpe comum, um jogador:** a escala global, que é o que o código usa.
- **Pausa só no atacante e no alvo,** com o resto do cenário vivo: `CustomTimeDilation` em 0,05 nos dois, e de volta a 1 depois de 0,06 s de tempo real. Conte com `GetWorld()->DeltaRealTimeSeconds`, e não com um *Timer* dentro do próprio ator.
- **Multiplayer:** nenhuma das duas. A escala global [é replicada](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/AWorldSettings) (aberta em 30/12/2026): chamada no servidor, freia a partida de todos; no cliente, só a dele, e o servidor o corrige. Congele a pose: `GetMesh()->GlobalAnimRateScale = 0.05f` nos dois personagens, em cada máquina.

Quem anda em que tempo, fora o `DeltaTime` e a réplica, é conhecimento da área: confira na sua versão o que o seu golpe usa.

**Um dono só.** Procure `SetGlobalTimeDilation` no projeto, no C++ e nos Blueprints, antes de colar. Câmera lenta passa a ser `DefinirCameraLenta(0.3)`, e `DefinirCameraLenta(1)` para voltar. O menu de pausa não entra na briga: `SetGamePaused` é outro mecanismo, e com ele ligado a pausa do golpe espera o menu fechar.

## As contas

```cpp demo/unreal/ContasDoImpacto.h#contas
#pragma once
#include "CoreMinimal.h"

/** Os três níveis: 0 leve, 1 médio, 2 forte. */
struct FNivelDeImpacto
{
    float Trauma, Pausa, Chute; // Pausa em segundos; Chute é o da mola do alvo

    static FNivelDeImpacto De(int32 Nivel)
    {
        static const FNivelDeImpacto Todos[] = {{0.1f, 0.f, -2.f}, {0.3f, 0.06f, -5.f}, {0.7f, 0.12f, -9.f}};
        return Todos[FMath::Clamp(Nivel, 0, 2)];
    }
};

/** Um dono só para a escala do tempo do mundo: pausa do golpe e câmera lenta. */
struct FEscalaDoTempo
{
    float NoGolpe = 0.05f;     // o jogo anda a 5% do tempo: quase para, e ainda se mexe
    float Limite = 0.2f;       // s: nenhuma pausa passa disto
    float CameraLenta = 1.f;

    /** Golpes seguidos usam o maior prazo, e não a soma. Quadro: GFrameCounter. */
    void Golpear(float Segundos, uint64 Quadro) { Resta = FMath::Max(Resta, FMath::Min(Segundos, Limite)); QuadroDoGolpe = Quadro; }

    /** Uma vez por quadro, com o tempo real. */
    float Passo(float DtReal, uint64 Quadro)
    {
        if (Quadro != QuadroDoGolpe) { Resta = FMath::Max(0.f, Resta - DtReal); } // o quadro do golpe já tinha andado antes dele
        return Resta > 0.f ? CameraLenta * NoGolpe : CameraLenta;
    }

private:
    float Resta = 0.f;
    uint64 QuadroDoGolpe = 0;
};

/** Tremor por trauma: cada golpe soma, e o deslocamento usa o quadrado, então batida pequena quase não treme. */
struct FTremorPorTrauma
{
    float Decai = 1.6f;    // trauma por segundo
    float Maximo = 35.f;   // cm, com trauma 1, em jogo visto de lado. Em terceira pessoa, comece com 10
    float Giro = 2.3f;     // graus, com trauma 1
    float Forca = 1.f;     // opção do menu: 0 desliga, 1 é o normal

    void Bater(float Quanto) { Trauma = FMath::Min(1.f, Trauma + Quanto); }

    /** Com o tempo real, e não o da pausa do golpe. X: para o lado, Y: para cima, Z: giro em graus. */
    FVector Passo(float DtReal)
    {
        T += DtReal;
        Trauma = FMath::Max(0.f, Trauma - Decai * DtReal);
        const double S = Trauma * Trauma * Forca;
        return FVector(Maximo * S * Onda(1.), Maximo * S * Onda(1.31), Giro * S * Onda(0.77));
    }

private:
    // Contínuo: FMath::FRand a cada quadro parece defeito, e muda com a taxa de quadros.
    double Onda(double K) const { return (FMath::Sin(T * 37. * K) + FMath::Sin(T * 61. * K + K)) * 0.5; }

    float Trauma = 0.f;
    double T = 0.;
};

/** Esmagar e esticar por mola: responde a golpes seguidos e dá o mesmo resultado a 30 e a 144 quadros por segundo. */
struct FMolaDeImpacto
{
    float Rigidez = 320.f, Amortece = 16.f;

    /** Negativo achata, positivo estica. */
    void Chutar(float Quanto) { V += Quanto; }

    /** Escala: a altura em Z e os lados em X e Y, que conservam o volume. */
    FVector Passo(float Dt)
    {
        const int32 N = FMath::Max(1, FMath::CeilToInt(Dt * 240.f)); // passos curtos: em um quadro longo, a mola explodiria
        const double H = Dt / N;
        for (int32 i = 0; i < N; i++) { V += (-Rigidez * (X - 1.) - Amortece * V) * H; X += V * H; }
        const double Z = FMath::Clamp(X, 0.5, 1.6), Lados = 1. / FMath::Sqrt(Z);
        return FVector(Lados, Lados, Z);
    }
    bool Parada() const { return FMath::Abs(X - 1.) < 0.001 && FMath::Abs(V) < 0.01; }

private:
    double X = 1., V = 0.;
};
```

## O evento e o tempo

```cpp demo/unreal/ImpactoNoMundo.h#impacto
#pragma once
#include "CoreMinimal.h"
#include "ContasDoImpacto.h"
#include "Subsystems/WorldSubsystem.h"
#include "ImpactoNoMundo.generated.h"

class AActor;

/** O evento único do golpe, e o único lugar do projeto que chama SetGlobalTimeDilation. A engine cria um por mundo. */
UCLASS()
class UImpactoNoMundo : public UTickableWorldSubsystem
{
    GENERATED_BODY()
public:
    /** Nivel: 0 leve, 1 médio, 2 forte. Chame no quadro do acerto. */
    UFUNCTION(BlueprintCallable, Category = "Impacto") void Bater(int32 Nivel, AActor* Alvo);
    UFUNCTION(BlueprintCallable, Category = "Impacto") void DefinirCameraLenta(float Escala); // 1 é o normal

    UPROPERTY(BlueprintReadWrite, Category = "Impacto") float ForcaDoTremor = 1.f; // opção do menu, de 0 a 1

    virtual void Tick(float DeltaTime) override;
    virtual TStatId GetStatId() const override { RETURN_QUICK_DECLARE_CYCLE_STAT(UImpactoNoMundo, STATGROUP_Tickables); }

private:
    void Aplicar(float DtReal);
    FEscalaDoTempo Tempo;
    float Aplicada = 1.f;
};
```

```cpp demo/unreal/ImpactoNoMundo.cpp#impacto-corpo
#include "ImpactoNoMundo.h"
#include "AlvoDeImpacto.h"
#include "Camera/PlayerCameraManager.h"
#include "CoreGlobals.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/GameplayStatics.h"
#include "TremorDaCamera.h"

void UImpactoNoMundo::Bater(int32 Nivel, AActor* Alvo)
{
    const FNivelDeImpacto N = FNivelDeImpacto::De(Nivel);
    if (UAlvoDeImpacto* Reage = Alvo ? Alvo->FindComponentByClass<UAlvoDeImpacto>() : nullptr) { Reage->Achatar(N.Chute); }
    if (N.Pausa > 0.f) { Tempo.Golpear(N.Pausa, GFrameCounter); Aplicar(0.f); }
    for (FConstPlayerControllerIterator It = GetWorld()->GetPlayerControllerIterator(); It; ++It) // na tela dividida, as duas tremem
    {
        APlayerCameraManager* Camera = It->Get()->PlayerCameraManager;
        if (!It->Get()->IsLocalController() || !Camera) { continue; }
        auto* Treme = Cast<UTremorDaCamera>(Camera->FindCameraModifierByClass(UTremorDaCamera::StaticClass()));
        if (!Treme) { Treme = Cast<UTremorDaCamera>(Camera->AddNewCameraModifier(UTremorDaCamera::StaticClass())); }
        Treme->Tremor.Forca = FMath::Clamp(ForcaDoTremor, 0.f, 1.f);
        Treme->Tremor.Bater(N.Trauma);
    }
    // Aqui entram o som (UGameplayStatics::PlaySoundAtLocation) e as partículas.
}

void UImpactoNoMundo::DefinirCameraLenta(float Escala) { Tempo.CameraLenta = Escala; Aplicar(0.f); }

void UImpactoNoMundo::Tick(float DeltaTime)
{
    Super::Tick(DeltaTime);
    Aplicar(FMath::Min(GetWorld()->DeltaRealTimeSeconds, 0.1f)); // DeltaTime vem com a escala: contar a pausa por ele a faria durar 20 vezes mais
}

void UImpactoNoMundo::Aplicar(float DtReal)
{
    const float Nova = Tempo.Passo(DtReal, GFrameCounter);
    if (Nova == Aplicada) { return; }
    Aplicada = Nova;
    UGameplayStatics::SetGlobalTimeDilation(this, Nova);
}
```

No acerto: `GetWorld()->GetSubsystem<UImpactoNoMundo>()->Bater(1, Alvo)`. Em Blueprint, *Get Impacto No Mundo → Bater*. A opção de tremor do menu escreve em `ForcaDoTremor`, de 0 a 1.

## Tremor

```cpp demo/unreal/TremorDaCamera.h#tremor
#pragma once
#include "CoreMinimal.h"
#include "Camera/CameraModifier.h"
#include "ContasDoImpacto.h"
#include "TremorDaCamera.generated.h"

/** Entra por cima da câmera pronta, no fim do quadro. A câmera do jogo nunca vê o tremor, então ele não se acumula. */
UCLASS()
class UTremorDaCamera : public UCameraModifier
{
    GENERATED_BODY()
public:
    FTremorPorTrauma Tremor;
    virtual bool ModifyCamera(float DeltaTime, FMinimalViewInfo& InOutPOV) override;
};
```

```cpp demo/unreal/TremorDaCamera.cpp#tremor-corpo
#include "TremorDaCamera.h"
#include "Camera/CameraTypes.h"
#include "Engine/World.h"

bool UTremorDaCamera::ModifyCamera(float DeltaTime, FMinimalViewInfo& InOutPOV)
{
    // DeltaTime anda a 5% na pausa do golpe, e é justamente nela que a tela precisa tremer.
    const FVector S = Tremor.Passo(FMath::Min(GetWorld()->DeltaRealTimeSeconds, 0.1f));
    InOutPOV.Location += InOutPOV.Rotation.RotateVector(FVector(0., S.X, S.Y));
    InOutPOV.Rotation.Roll += S.Z;
    return false; // os outros modificadores continuam
}
```

`Maximo` está em 35 cm, para fase vista de lado com 10 m de altura na tela. Em terceira pessoa, com a câmera a 4 m, comece em 10. Em primeira pessoa, 0 cm e só o giro.

### Ou o Camera Shake da engine

Bom para quem ajusta sem programar, e para tremor contínuo (motor, terremoto). Crie um Blueprint filho de *CameraShakeBase*, com estes números de partida:

| Campo | Valor |
|---|---|
| *Single Instance* | ligado: golpe seguido recomeça o tremor, em vez de somar |
| *Root Shake Pattern* | *Perlin Noise* |
| *Duration*, *Blend In* e *Blend Out* | 0,4 s, 0 e 0,3 s |
| *Location*: *Y* e *Z* | *Amplitude* 10 e *Frequency* 8 |
| *Rotation*: *Roll* | *Amplitude* 2 e *Frequency* 6 |

Toque com `Controle->ClientStartCameraShake(Classe, Trauma * Trauma * ForcaDoTremor)`: o quadrado do trauma é a escala. Explosão que treme conforme a distância é `UGameplayStatics::PlayWorldCameraShake`. Os campos são os da [página de Camera Shakes](https://dev.epicgames.com/documentation/en-us/unreal-engine/camera-shakes-in-unreal-engine) (aberta em 30/12/2026); os valores são ponto de partida. Ele anda no tempo do mundo: na pausa do golpe, quase para, e treme de verdade quando ela acaba.

## Esmagar e esticar

```cpp demo/unreal/AlvoDeImpacto.h#alvo
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "ContasDoImpacto.h"
#include "AlvoDeImpacto.generated.h"

class USceneComponent;

/** Em quem apanha: esmaga e estica a malha. O colisor não muda de tamanho. */
UCLASS(ClassGroup = (Impacto), meta = (BlueprintSpawnableComponent))
class UAlvoDeImpacto : public UActorComponent
{
    GENERATED_BODY()
public:
    UAlvoDeImpacto();
    void Achatar(float Chute);
    virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

protected:
    virtual void BeginPlay() override;

private:
    UPROPERTY() TObjectPtr<USceneComponent> Visual;
    FMolaDeImpacto Mola;
    FVector Escala = FVector::OneVector;
};
```

```cpp demo/unreal/AlvoDeImpacto.cpp#alvo-corpo
#include "AlvoDeImpacto.h"
#include "Components/MeshComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/World.h"
#include "GameFramework/Character.h"

UAlvoDeImpacto::UAlvoDeImpacto()
{
    PrimaryComponentTick.bCanEverTick = true;
    PrimaryComponentTick.bStartWithTickEnabled = false; // só trabalha depois de apanhar
}

void UAlvoDeImpacto::BeginPlay()
{
    Super::BeginPlay();
    const ACharacter* Personagem = Cast<ACharacter>(GetOwner());
    if (Personagem) { Visual = Personagem->GetMesh(); } // a origem da malha do personagem fica no pé: ele achata para o chão
    else { Visual = GetOwner()->FindComponentByClass<UMeshComponent>(); }
    if (Visual) { Escala = Visual->GetRelativeScale3D(); }
}

void UAlvoDeImpacto::Achatar(float Chute)
{
    if (!Visual) { return; }
    Mola.Chutar(Chute);
    SetComponentTickEnabled(true);
}

void UAlvoDeImpacto::TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction)
{
    Super::TickComponent(DeltaTime, TickType, ThisTickFunction);
    const FVector S = Mola.Passo(FMath::Min(GetWorld()->DeltaRealTimeSeconds, 0.1f));
    const bool bParou = Mola.Parada();
    Visual->SetRelativeScale3D(bParou ? Escala : FVector(Escala.X * S.X, Escala.Y * S.Y, Escala.Z * S.Z));
    if (bParou) { SetComponentTickEnabled(false); }
}
```

Fora de um `ACharacter`, a malha precisa ser filha do colisor, com a origem no pé. Malha que é a própria raiz, ou que tem colisão, muda o jogo ao achatar.

**Piscar:** com uma malha, *Set Overlay Material* com um material branco sem luz por 2 quadros, e depois `nullptr`. Respeite a opção de reduzir flashes.

## Conferir no editor

- Com um `UE_LOG` de `UGameplayStatics::GetGlobalTimeDilation(this)` por quadro, a 60 por segundo, o golpe médio mostra 4 quadros em 0,05 e o forte, 8.
- `showdebug camera`: bata 20 vezes seguidas, parado, e espere 1 s. A posição volta ao valor de antes, exata.
- Abra o menu no meio de um golpe forte e feche: o jogo termina a pausa e volta a 1.
- Ponha `ForcaDoTremor` em 0: a câmera não se mexe, e o alvo ainda achata.

## Só na Unreal

- **Contar a pausa com `DeltaTime` ou com um *Timer*:** os dois vêm com a escala. Em 0,05, esperar 0,06 s demora 1,2 s.
- **A escala nova só vale no quadro seguinte:** o `DeltaTime` do quadro do golpe já foi calculado. Por isso `FEscalaDoTempo` não desconta esse quadro.
- **`SetGlobalTimeDilation(0)`** não chega a zero: a engine segura em *Min Global Time Dilation*, nos *World Settings*.
- **Mexer no `SetRelativeLocation` da câmera** para tremer briga com o *Spring Arm* e com a mola de `camera-systems`. O *Camera Modifier* entra depois dos dois.
- **Tremor e legenda:** a UMG não treme com a câmera. Se o golpe precisa sacudir a interface, use a mesma conta em uma *Render Translation*.
- **Escalar o `ACharacter` ou a cápsula** no lugar da malha: ele afunda no chão ou é empurrado para fora da parede.
- **`CustomTimeDilation` em personagem com rede** muda o tempo do movimento só naquela máquina, e o servidor puxa o jogador de volta.
