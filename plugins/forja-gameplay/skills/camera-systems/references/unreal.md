# Camera systems na Unreal

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9.

Os testes estão em [CameraTestes.cpp](../demo/unreal/CameraTestes.cpp) e aparecem no *Session Frontend* como `Forja.Camera`. Eles chegam aos números da skill a 30, 60 e 144 quadros por segundo.

## Escolha o caminho

| Seu caso | Use |
|---|---|
| Terceira pessoa a pé | *Spring Arm* da engine, com `UBracoDeTerceiraPessoa` no lugar dele |
| Terceira pessoa, protótipo | *Spring Arm* puro: *Use Pawn Control Rotation*, *Enable Camera Lag*, *Camera Lag Speed* em `1 ÷ tempo da mola` (6,7 para 0,15 s) |
| Atrás de um veículo | `UCameraDeVeiculo`. O *Camera Lag* atrasa a posição no mundo: a 230 km/h, 16 m |
| Fase vista de lado | `UCameraDeLado` |
| Várias câmeras com mistura feita por designer | *Gameplay Cameras*, que na 5.9 ainda é [Experimental](https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-camera-system) (aberta em 30/12/2026): bom para testar, arriscado para publicar |
| Cutscene | *Sequencer*, com *Cine Camera Actor* |

O que muda entre o *Spring Arm* puro e a versão daqui:

| | *Spring Arm* puro | `UBracoDeTerceiraPessoa` |
|---|---|---|
| Parede sai do caminho | a câmera volta de uma vez | volta em 0,8 s |
| Pulo | a tela sobe e desce junto | espera o pouso; na queda, acompanha |
| Taxa de quadros | com *Use Camera Lag Substepping* ligado, quase não muda | não muda |

## As contas

```cpp demo/unreal/ContasDaCamera.h#contas
#pragma once
#include "CoreMinimal.h"

/** Mola com amortecimento crítico: chega rápido, não passa do ponto e dá o mesmo resultado em qualquer taxa de quadros. */
struct FMolaDaCamera
{
    double Passo(double Atual, double Alvo, double Tempo, double Dt)
    {
        const double W = 2. / FMath::Max(1.e-4, Tempo), X = W * Dt, Cai = 1. / (1. + X + 0.48 * X * X + 0.235 * X * X * X);
        const double Falta = Atual - Alvo, Anda = (Velocidade + W * Falta) * Dt;
        Velocidade = (Velocidade - W * Anda) * Cai;
        return Alvo + (Falta + Anda) * Cai;
    }
    void Zerar() { Velocidade = 0.; }

private:
    double Velocidade = 0.;
};

/** Distância da câmera quando uma parede entra no caminho: encurta na hora, volta devagar. */
struct FBracoDaCamera
{
    float TempoDeVolta = 0.4f; // s

    /** Desejada: sem parede. Livre: até onde a esfera andou sem bater. */
    double Passo(double Desejada, double Livre, float Dt)
    {
        const double Falta = FMath::Max(0., Desejada - Livre);
        if (Falta >= Encurtado) { Encurtado = Falta; Mola.Zerar(); } // na hora: um quadro de atraso mostra o lado de dentro da parede
        else { Encurtado = Mola.Passo(Encurtado, Falta, TempoDeVolta, Dt); }
        return Desejada - Encurtado;
    }

private:
    FMolaDaCamera Mola;
    double Encurtado = 0.;
};

/** Altura que a câmera segue: espera o pouso para subir, e acompanha a queda. */
struct FAlturaDePouso
{
    float Subir = 0.4f;   // s da mola, depois de pousar mais alto
    float Descer = 0.1f;  // s da mola na queda: quem cai precisa ver onde vai pousar
    float Folga = 300.f;  // cm acima do último chão sem mexer a câmera: um pouco mais que o pulo

    void Iniciar(double Z) { Valor = Chao = Z; Mola.Zerar(); }

    double Passo(double Z, bool bNoChao, float Dt)
    {
        if (bNoChao || Z < Chao) { Chao = Z; }
        else if (Z > Chao + Folga) { Chao = Z - Folga; } // elevador, trampolim, voo
        return Valor = Mola.Passo(Valor, Chao, Chao < Valor ? Descer : Subir, Dt);
    }

private:
    FMolaDaCamera Mola;
    double Valor = 0., Chao = 0.;
};

/** O ponto que fica no centro da tela: segue o personagem com mola na horizontal e só sobe no pouso. */
struct FCentroDaCamera
{
    float Tempo = 0.15f;   // s: a 600 cm/s, a câmera fica 90 cm para trás
    float Corte = 2000.f;  // cm: acima disto foi teleporte, e a câmera pula em vez de deslizar
    FAlturaDePouso Vertical;

    FVector Passo(const FVector& Alvo, bool bNoChao, float Dt)
    {
        if (!bPronto || FVector::Dist(Alvo, Valor) > Corte) { bPronto = true; Valor = Alvo; Vertical.Iniciar(Alvo.Z); MolaX.Zerar(); MolaY.Zerar(); }
        return Valor = FVector(MolaX.Passo(Valor.X, Alvo.X, Tempo, Dt), MolaY.Passo(Valor.Y, Alvo.Y, Tempo, Dt), Vertical.Passo(Alvo.Z, bNoChao, Dt));
    }

private:
    FMolaDaCamera MolaX, MolaY;
    FVector Valor = FVector::ZeroVector; // sem isto, nasce com lixo de memória
    bool bPronto = false;
};
```

```cpp demo/unreal/OlharDaCamera.h#olhar
#pragma once
#include "CoreMinimal.h"

/** O que o mouse ou o analógico pedem, em graus de giro (X) e de inclinação (Y). */
struct FOlharDaCamera
{
    float GrausPorUnidade = 1.4f;    // mouse: calibre uma vez; dá 0,1 grau por pixel se o valor já chega multiplicado por 0,07
    float GrausPorSegundo = 180.f;   // analógico no fim do curso
    float Sensibilidade = 1.f;       // opção do menu
    bool bInverterX = false, bInverterY = false; // opções do menu
    float Minimo = -70.f, Maximo = 30.f;         // graus: negativo olha para baixo

    /** O mouse já entrega o quanto andou no quadro. O analógico entrega velocidade, e só ele usa o tempo. */
    FVector2D DoMouse(const FVector2D& Valor) const { return Opcoes(Valor * GrausPorUnidade); }
    FVector2D DoAnalogico(const FVector2D& Valor, float Dt) const { return Opcoes(Valor * (GrausPorSegundo * Dt)); }

    FRotator Girar(const FRotator& Atual, const FVector2D& Graus) const
    {
        return FRotator(FMath::Clamp(FRotator::NormalizeAxis(Atual.Pitch) + Graus.Y, static_cast<double>(Minimo), static_cast<double>(Maximo)), Atual.Yaw + Graus.X, 0.);
    }

private:
    FVector2D Opcoes(const FVector2D& G) const { return FVector2D(bInverterX ? -G.X : G.X, bInverterY ? -G.Y : G.Y) * Sensibilidade; }
};
```

```cpp demo/unreal/PerseguicaoDoVeiculo.h#perseguicao
#pragma once
#include "CoreMinimal.h"
#include "ContasDaCamera.h"

/** Câmera atrás de um veículo: a mola fica no ângulo e no recuo, e a posição sai deles. Distâncias em cm, ângulos em graus. */
struct FPerseguicaoDoVeiculo
{
    float Tempo = 0.25f;                      // s da mola
    float Recuo = 600.f, Folga = 150.f;       // parado, e quanto a mais na velocidade máxima
    float Altura = 220.f;
    float Olhar = 0.4f;                       // s à frente
    float VelocidadeMaxima = 6400.f;          // cm/s: 230 km/h
    float Pancada = 0.1f;                     // s que a mira leva para aceitar uma velocidade nova
    float Caminho = 0.5f;                     // na derrapagem, de 0 (atrás do bico) a 1 (atrás de onde o veículo vai)
    float FovParado = 60.f, FovNoMaximo = 78.f; // na vertical, como nas outras engines

    FVector Posicao = FVector::ZeroVector, Mira = FVector::ZeroVector; // sem isto, nascem com lixo de memória
    double RecuoAgora = 0., Fov = 60.;

    /** Ao começar e ao teleportar: atrás do veículo, sem deslizar até lá. */
    void Iniciar(double Giro) { Angulo = Giro; RecuoAgora = Recuo; MolaDoAngulo.Zerar(); MolaDoRecuo.Zerar(); MolaX.Zerar(); MolaY.Zerar(); bComecou = false; }

    /** Uma vez por quadro. Giro: o yaw do veículo. Velocidade: nos eixos do mundo, como GetVelocity devolve. */
    void Passo(const FVector& Alvo, double Giro, FVector Velocidade, float Dt)
    {
        Velocidade.Z = 0.; // salto e buraco não balançam a mira
        const double Rapidez = FMath::Min(1., Velocidade.Size() / VelocidadeMaxima);
        const double Desvio = FMath::FindDeltaAngleDegrees(Giro, FMath::RadiansToDegrees(FMath::Atan2(Velocidade.Y, Velocidade.X)));
        if (FMath::Abs(Desvio) < 86.) { Giro += Desvio * Caminho * FMath::Min(1., Velocidade.Size() / 1400.); } // de ré e parado, vale só o bico
        Angulo = MolaDoAngulo.Passo(Angulo, Angulo + FMath::FindDeltaAngleDegrees(Angulo, Giro), Tempo, Dt); // pelo lado curto: sem isto ela dá a volta ao cruzar 180
        RecuoAgora = MolaDoRecuo.Passo(RecuoAgora, Recuo + Folga * Rapidez, Tempo, Dt);
        Posicao = Alvo - FRotator(0., Angulo, 0.).Vector() * RecuoAgora + FVector(0., 0., Altura);
        // Na batida a velocidade muda em um quadro: crua, ela viraria a câmera até 20 graus de uma vez.
        Suave = bComecou ? FVector(MolaX.Passo(Suave.X, Velocidade.X, Pancada, Dt), MolaY.Passo(Suave.Y, Velocidade.Y, Pancada, Dt), 0.) : Velocidade;
        bComecou = true;
        Mira = Alvo + Suave * Olhar;
        Fov = FMath::Lerp(static_cast<double>(FovParado), static_cast<double>(FovNoMaximo), FMath::Pow(FMath::Min(1., Suave.Size() / VelocidadeMaxima), 1.5));
    }

    /** O campo de visão da Unreal é na horizontal: 60 graus na vertical são 91,5 em tela 16:9. */
    static double Horizontal(double Vertical, double Aspecto) { return FMath::RadiansToDegrees(2. * FMath::Atan2(FMath::Tan(FMath::DegreesToRadians(Vertical) * 0.5) * Aspecto, 1.)); }

private:
    FMolaDaCamera MolaDoAngulo, MolaDoRecuo, MolaX, MolaY;
    FVector Suave = FVector::ZeroVector;
    double Angulo = 0.;
    bool bComecou = false;
};
```

```cpp demo/unreal/SeguirDeLado.h#de-lado
#pragma once
#include "CoreMinimal.h"
#include "ContasDaCamera.h"

/** Fase vista de lado: zona morta, antecipação na direção do movimento, mola, e corte quando o alvo teleporta. Tudo em fração da tela. X é o eixo da fase, Y é a altura. */
struct FSeguirDeLado
{
    float Tela = 1800.f;                 // cm de largura que a câmera mostra
    float Corte = 3600.f;                // cm: acima de 2 telas, foi teleporte
    float VelocidadeMaxima = 600.f;      // a do personagem, em cm/s
    float Frente = 0.15f, Morta = 0.02f; // frações da tela: quanto ela olha à frente, e quanto ele anda sem mexê-la
    float Tempo = 0.3f;                  // s da mola na horizontal
    FAlturaDePouso Vertical;

    void Iniciar(const FVector2D& Alvo) { Posicao = Alvo; Mola.Zerar(); Vertical.Iniciar(Alvo.Y); bPronto = true; }

    FVector2D Passo(const FVector2D& Alvo, double Velocidade, bool bNoChao, float Dt)
    {
        const float ZonaMorta = Morta * Tela, MaisAFrente = Frente * Tela, Antecipar = MaisAFrente / VelocidadeMaxima;
        if (!bPronto || (Alvo - Posicao).Size() > Corte) { Iniciar(Alvo); return Posicao; }
        double Meta = Alvo.X + FMath::Clamp(Velocidade * Antecipar, -static_cast<double>(MaisAFrente), static_cast<double>(MaisAFrente));
        Meta = FMath::Abs(Meta - Posicao.X) <= ZonaMorta ? Posicao.X : Meta - FMath::Sign(Meta - Posicao.X) * ZonaMorta; // só o que passou da zona
        Meta += Velocidade * Tempo; // a mola fica velocidade × tempo para trás: isto devolve
        return Posicao = FVector2D(Mola.Passo(Posicao.X, Meta, Tempo, Dt), Vertical.Passo(Alvo.Y, bNoChao, Dt));
    }

private:
    FMolaDaCamera Mola;
    FVector2D Posicao = FVector2D::ZeroVector;
    bool bPronto = false;
};
```

| Medido na lógica, fora do editor | 30 quadros | 60 | 144 |
|---|---|---|---|
| Veículo, de 0 a 230 km/h com curva e freada: distância | 6,00 a 7,50 m | igual | igual |
| Terceira pessoa a 6 m/s: quanto a câmera fica para trás | 80 cm | 85 cm | 88 cm |
| De lado a 6 m/s, com 18 m de largura: quanto a tela mostra a mais à frente | 2,44 m (14%) | 2,39 m (13%) | 2,36 m (13%) |
| Parede sai do caminho: tempo até voltar de 1 a 5,5 m, com 6 pedidos | 0,80 s | 0,78 s | 0,78 s |

## Terceira pessoa

No `<SeuJogo>.Build.cs`: `Core`, `CoreUObject`, `Engine`, `InputCore` e `EnhancedInput`.

```cpp demo/unreal/BracoDeTerceiraPessoa.h#braco
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/SpringArmComponent.h"
#include "ContasDaCamera.h"
#include "BracoDeTerceiraPessoa.generated.h"

/** O Spring Arm da engine, com duas trocas: a mola não depende da taxa de quadros, e a volta depois da parede é devagar. */
UCLASS(ClassGroup = (Camera), meta = (BlueprintSpawnableComponent))
class UBracoDeTerceiraPessoa : public USpringArmComponent
{
    GENERATED_BODY()
public:
    UBracoDeTerceiraPessoa();

    UPROPERTY(EditAnywhere, Category = "Camera") FVector Ombro = FVector::ZeroVector; // use no lugar de Socket Offset, que este componente escreve

protected:
    virtual void UpdateDesiredArmLocation(bool bDoTrace, bool bDoLocationLag, bool bDoRotationLag, float DeltaTime) override;
    virtual FVector BlendLocations(const FVector& DesiredArmLocation, const FVector& TraceHitLocation, bool bHitSomething, float DeltaTime) override;

private:
    FCentroDaCamera Centro;
    FBracoDaCamera Braco;
};
```

```cpp demo/unreal/BracoDeTerceiraPessoa.cpp#braco-corpo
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
```

E o personagem que o usa. Com o de `character-controller`, troque `ACharacter` por `APersonagem`:

```cpp demo/unreal/PersonagemComCamera.h#personagem
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "OlharDaCamera.h"
#include "PersonagemComCamera.generated.h"

class UBracoDeTerceiraPessoa;
class UCameraComponent;
class UInputAction;
struct FInputActionValue;

/** Terceira pessoa com o olhar no mouse e no analógico. Troque a classe mãe pelo seu personagem. */
UCLASS()
class APersonagemComCamera : public ACharacter
{
    GENERATED_BODY()
public:
    APersonagemComCamera(const FObjectInitializer& Inicializador);

    FOlharDaCamera Olhar; // o menu escreve aqui: sensibilidade e inversão

protected:
    virtual void SetupPlayerInputComponent(UInputComponent* Entrada) override;

    // Duas ações, porque a conta é outra: o mouse entrega distância, e o analógico, velocidade. As duas são Axis2D.
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TObjectPtr<UInputAction> OlharMouse;     // Mouse XY 2D-Axis
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TObjectPtr<UInputAction> OlharAnalogico; // Gamepad Right Thumbstick 2D-Axis, com Dead Zone
    UPROPERTY(VisibleAnywhere, Category = "Camera") TObjectPtr<UBracoDeTerceiraPessoa> Braco;
    UPROPERTY(VisibleAnywhere, Category = "Camera") TObjectPtr<UCameraComponent> Lente;

private:
    void AoOlharMouse(const FInputActionValue& Valor);
    void AoOlharAnalogico(const FInputActionValue& Valor);
    void Girar(const FVector2D& Graus);
};
```

```cpp demo/unreal/PersonagemComCamera.cpp#personagem-corpo
#include "PersonagemComCamera.h"
#include "BracoDeTerceiraPessoa.h"
#include "Camera/CameraComponent.h"
#include "Engine/World.h"
#include "EnhancedInputComponent.h"
#include "GameFramework/Controller.h"
#include "InputAction.h"
#include "InputActionValue.h"
#include "PerseguicaoDoVeiculo.h"

APersonagemComCamera::APersonagemComCamera(const FObjectInitializer& Inicializador)
    : Super(Inicializador)
{
    bUseControllerRotationYaw = false; // a câmera gira livre; quem vira o corpo é o movimento
    Braco = CreateDefaultSubobject<UBracoDeTerceiraPessoa>(TEXT("Braco"));
    Braco->SetupAttachment(RootComponent);
    Braco->SetRelativeLocation(FVector(0., 0., 60.)); // do centro da cápsula até a altura da cabeça
    Lente = CreateDefaultSubobject<UCameraComponent>(TEXT("Lente"));
    Lente->SetupAttachment(Braco, USpringArmComponent::SocketName);
    Lente->SetFieldOfView(static_cast<float>(FPerseguicaoDoVeiculo::Horizontal(60., 16. / 9.)));
}

void APersonagemComCamera::SetupPlayerInputComponent(UInputComponent* Entrada)
{
    Super::SetupPlayerInputComponent(Entrada);
    if (UEnhancedInputComponent* Melhorada = Cast<UEnhancedInputComponent>(Entrada))
    {
        Melhorada->BindAction(OlharMouse, ETriggerEvent::Triggered, this, &APersonagemComCamera::AoOlharMouse);
        Melhorada->BindAction(OlharAnalogico, ETriggerEvent::Triggered, this, &APersonagemComCamera::AoOlharAnalogico);
    }
}

void APersonagemComCamera::AoOlharMouse(const FInputActionValue& Valor) { Girar(Olhar.DoMouse(Valor.Get<FVector2D>())); }
void APersonagemComCamera::AoOlharAnalogico(const FInputActionValue& Valor) { Girar(Olhar.DoAnalogico(Valor.Get<FVector2D>(), GetWorld()->GetDeltaSeconds())); }

// Direto no controle, e não com AddControllerYawInput: aquela função ainda multiplica pelas escalas antigas do projeto.
void APersonagemComCamera::Girar(const FVector2D& Graus) { if (AController* Quem = GetController()) { Quem->SetControlRotation(Olhar.Girar(Quem->GetControlRotation(), Graus)); } }
```

No editor:

1. Crie `IA_OlharMouse` e `IA_OlharAnalogico`, as duas *Axis2D*, e ligue nelas *Mouse XY 2D-Axis* e *Gamepad Right Thumbstick 2D-Axis* no seu *Input Mapping Context*. No analógico, ponha *Dead Zone*. Não ponha *Negate* em nenhuma: quem inverte é `FOlharDaCamera`.
2. Crie um Blueprint filho de `PersonagemComCamera`. Em *Controles*, preencha *Olhar Mouse* e *Olhar Analogico*, e também os campos do seu personagem, se a classe mãe é ele. Ponha a malha e escolha esse Blueprint em *Default Pawn Class*, no *Game Mode*. Com os campos vazios, a câmera não gira.
3. **Calibre o mouse uma vez.** Arraste 100 pixels para o lado e veja o yaw em `showdebug camera`: precisa mudar 10 graus. O projeto pode multiplicar o mouse antes de entregar (*Project Settings → Input → Axis Config*, 0,07 nos modelos). Se girar 140 graus, o valor chega cru: use `GrausPorUnidade` em 0,1.
4. Câmera colada na nuca: é o próprio personagem, uma arma ou um item bloqueando o canal *Camera*. No colisor dele, ponha *Camera* em *Ignore*.
5. Câmera por cima do ombro: `Ombro` em (0, 50, 10).

## Atrás de um veículo, e de lado

As duas são `UCameraComponent` com a posição calculada. A engine pede a imagem ao componente no fim do quadro, por `GetCameraView`, e é ali que a conta roda.

```cpp demo/unreal/CameraDeVeiculo.h#veiculo
#pragma once
#include "CoreMinimal.h"
#include "Camera/CameraComponent.h"
#include "ContasDaCamera.h"
#include "PerseguicaoDoVeiculo.h"
#include "CameraDeVeiculo.generated.h"

/** No veículo, presa à raiz. A engine chama GetCameraView no fim do quadro, depois da física e de todos os Ticks: não precisa de Tick nem de Spring Arm. */
UCLASS(ClassGroup = (Camera), meta = (BlueprintSpawnableComponent))
class UCameraDeVeiculo : public UCameraComponent
{
    GENERATED_BODY()
public:
    virtual void GetCameraView(float DeltaTime, FMinimalViewInfo& DesiredView) override;

    /** Chame depois de teleportar o veículo. */
    UFUNCTION(BlueprintCallable, Category = "Camera") void Cortar() { bCortar = true; }

    FPerseguicaoDoVeiculo Seguir;
    UPROPERTY(EditAnywhere, Category = "Camera") float Centro = 100.f; // cm acima da raiz do veículo: daqui sai a esfera que procura parede
    UPROPERTY(EditAnywhere, Category = "Camera") float Raio = 25.f;    // cm da esfera

private:
    FBracoDaCamera Braco;
    bool bCortar = true;
};
```

```cpp demo/unreal/CameraDeVeiculo.cpp#veiculo-corpo
#include "CameraDeVeiculo.h"
#include "Engine/HitResult.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"

void UCameraDeVeiculo::GetCameraView(float DeltaTime, FMinimalViewInfo& DesiredView)
{
    Super::GetCameraView(DeltaTime, DesiredView);
    const AActor* Dono = GetOwner();
    const FVector Alvo = Dono->GetActorLocation();
    const double Giro = Dono->GetActorRotation().Yaw;
    if (bCortar) { Seguir.Iniciar(Giro); Braco = FBracoDaCamera(); bCortar = false; }
    Seguir.Passo(Alvo, Giro, Dono->GetVelocity(), DeltaTime);

    const FVector Origem = Alvo + FVector(0., 0., Centro), Ate = Seguir.Posicao - Origem;
    FHitResult Parede;
    const FCollisionQueryParams Opcoes(TEXT("CameraDeVeiculo"), false, Dono); // o próprio veículo não conta
    const bool bBateu = GetWorld()->SweepSingleByChannel(Parede, Origem, Seguir.Posicao, FQuat::Identity, ECC_Camera, FCollisionShape::MakeSphere(Raio), Opcoes);

    DesiredView.Location = Origem + Ate.GetSafeNormal() * Braco.Passo(Ate.Size(), bBateu ? static_cast<double>(Parede.Distance) : Ate.Size(), DeltaTime);
    DesiredView.Rotation = (Seguir.Mira - DesiredView.Location).Rotation();
    DesiredView.FOV = static_cast<float>(FPerseguicaoDoVeiculo::Horizontal(Seguir.Fov, DesiredView.AspectRatio));
}
```

`GetVelocity` já devolve a velocidade nos eixos do mundo. Se o seu veículo se move por conta própria, sem física, sobrescreva `GetVelocity` nele; com zero, a câmera não recua nem abre o campo de visão.

```cpp demo/unreal/CameraDeLado.h#lado
#pragma once
#include "CoreMinimal.h"
#include "Camera/CameraComponent.h"
#include "SeguirDeLado.h"
#include "CameraDeLado.generated.h"

/** No personagem de uma fase vista de lado. A fase anda no eixo Y do mundo, e a câmera olha para +X. */
UCLASS(ClassGroup = (Camera), meta = (BlueprintSpawnableComponent))
class UCameraDeLado : public UCameraComponent
{
    GENERATED_BODY()
public:
    virtual void GetCameraView(float DeltaTime, FMinimalViewInfo& DesiredView) override;

    FSeguirDeLado Seguir;
    UPROPERTY(EditAnywhere, Category = "Camera") float Distancia = 900.f; // cm: com 90 graus na horizontal, a tela mostra 18 m
    UPROPERTY(EditAnywhere, Category = "Camera") FVector2D Min = FVector2D(-100000., -100000.); // até onde vai o centro da tela: Y e Z do mundo
    UPROPERTY(EditAnywhere, Category = "Camera") FVector2D Max = FVector2D(100000., 100000.);
};
```

```cpp demo/unreal/CameraDeLado.cpp#lado-corpo
#include "CameraDeLado.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"

void UCameraDeLado::GetCameraView(float DeltaTime, FMinimalViewInfo& DesiredView)
{
    Super::GetCameraView(DeltaTime, DesiredView);
    const ACharacter* Dono = Cast<ACharacter>(GetOwner());
    if (!Dono) { return; }
    const FVector Alvo = Dono->GetActorLocation();
    Seguir.Tela = 2.f * Distancia * FMath::Tan(FMath::DegreesToRadians(DesiredView.FOV) * 0.5f); // o que a câmera mostra no plano do personagem
    Seguir.Corte = 2.f * Seguir.Tela;
    Seguir.VelocidadeMaxima = Dono->GetCharacterMovement()->MaxWalkSpeed;
    const FVector2D Onde = Seguir.Passo(FVector2D(Alvo.Y, Alvo.Z), Dono->GetVelocity().Y, Dono->GetCharacterMovement()->IsMovingOnGround(), DeltaTime);
    DesiredView.Location = FVector(Alvo.X - Distancia, FMath::Clamp(Onde.X, Min.X, Max.X), FMath::Clamp(Onde.Y, Min.Y, Max.Y));
    DesiredView.Rotation = FRotator::ZeroRotator;
}
```

De lado, a antecipação, a zona morta e o corte são frações da largura que a câmera mostra. Ela e a velocidade máxima saem do próprio ator, então servem a qualquer `Distancia`. `Vertical.Folga` está em cm: um pouco mais que a altura do pulo.

Ponha só uma câmera ativa por ator: com duas, vale a primeira que a engine achar.

## Trocar de câmera

`SetViewTargetWithBlend(OutroAtor, 0.6f)`, no `APlayerController`, mistura até a câmera de outro ator (sala do chefe, câmera fixa). Com 0 no tempo, é corte seco. Para voltar, passe o `Pawn`. Ao teleportar, chame `PlayerCameraManager->SetGameCameraCutThisFrame()`: sem ele, o borrão de movimento risca a tela no quadro do corte.

O tremor não entra em nenhuma destas classes: é um *Camera Modifier*, que está em `game-feel`.

## Conferir no editor

- Console: `showdebug camera` mostra posição, giro e campo de visão a cada quadro.
- `t.MaxFPS 30` e depois `t.MaxFPS 144`: a distância até o alvo e o tempo de volta da parede não mudam.
- Parado, a posição da câmera em `showdebug camera` não muda nem na última casa.
- Encoste as costas do personagem em uma parede e gire a câmera uma volta: nenhum quadro mostra o lado de dentro.
- Acelere o veículo ao máximo em reta: a distância até ele vai de 6,4 m a 7,8 m. São os 6 a 7,5 m do recuo com os 2,2 m de altura.

## Só na Unreal

- **O campo de visão é na horizontal.** 60 graus nas outras engines, que contam na vertical, são 91,5 aqui em tela 16:9; 78 são 110,4. `Horizontal()` faz a conta. Em tela ultralarga, para a altura não mudar, ponha em `DefaultEngine.ini`, na seção `[/Script/Engine.LocalPlayer]`: `AspectRatioAxisConstraint=AspectRatio_MaintainYFOV`.
- **Pitch positivo olha para cima,** ao contrário da Unity e do three.js. E `ControlRotation` vem de 0 a 360: 350 é olhar 10 graus para baixo. Limitar sem `NormalizeAxis` trava a câmera no teto.
- **`AddControllerYawInput` multiplica de novo** com *Enable Legacy Input Scales* ligado. Por isso o código escreve em `SetControlRotation`.
- **`FMath::VInterpTo(Atual, Alvo, Dt, 10)`** parece certo por receber o `Dt`, e quase é: anda `Dt × 10` do que falta. A 30 quadros, em 0,3 s, dá 9,74 de 10; a 240, 9,53. Com velocidade alta e quadro longo, ele chega de uma vez.
- **Câmera movida no `Tick` do ator** roda antes da física, no grupo *Pre Physics*, e persegue a posição do quadro passado. *Spring Arm* roda depois dela, e `GetCameraView`, no fim.
- **Física com *Tick Physics Async*** anda em passo fixo, e a velocidade muda em degraus. Se só a mira do veículo tremer, é isso: interpole a velocidade antes de passar para `Seguir.Passo`.
- **Tela dividida:** cada jogador tem o seu `PlayerCameraManager` e a câmera do seu `Pawn`. Nada muda no código.

Nomes e comentários das funções foram conferidos na referência da 5.9, aberta em 30/12/2026: [Spring Arm](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USpringArmComponent), [Camera Component](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UCameraComponent) e [Player Camera Manager](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/APlayerCameraManager). A ordem do quadro, o valor do mouse e a física assíncrona são conhecimento da área.
