# Netcode na Unreal: o que já vem pronto e o que é sua parte

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9.

Para personagem que anda, a Unreal já traz os passos 1 a 5 da skill. Faltam o alvo que volta no tempo, e a suavização de tudo o que não é personagem. São os dois códigos daqui, e eles só pedem os módulos `Core`, `CoreUObject` e `Engine`. RPC, variável replicada, vida, itens e salas estão em `unreal-replication`.

## Passo a passo

| Passo da skill | Na Unreal | Sua parte |
|---|---|---|
| 1. O servidor decide | variável replicada só desce, do servidor para o cliente | mandar pedido por RPC, e nunca resultado |
| 2. Prever o próprio jogador | `CharacterMovementComponent` | nada, se o movimento mora dentro dele |
| 3. Reconciliar | ele guarda os passos, recebe a correção e os refaz | pôr no *saved move* o que você acrescentou: corrida, esquiva, tempo de pulo. Está em `unreal-character-input` |
| 4. Reenviar o que se perdeu | ele cuida do movimento; `Reliable` cuida do RPC | não marcar tudo como `Reliable`: uma perda segura os seguintes |
| 5. Aceitar o buraco grande | ele corrige e segue | travar o controle e avisar depois de 0,5 s sem resposta |
| 6. Mostrar os outros no passado | personagens são suavizados (`NetworkSmoothingMode`) | todo o resto: `AObjetoInterpolado`, abaixo |
| 7. Voltar o mundo para o tiro | **não vem pronto** | `UHistoricoDoCorpo`, abaixo |
| 8. Simular rede ruim | *Network Emulation*, no editor, no console e na linha de comando | usar desde o primeiro dia |
| 9. Validar | `WithValidation` desconecta quem mente | conferir cadência, distância e posse, sem desconectar: `unreal-replication` |
| 10. O tempo é do servidor | detecção de relógio adulterado, que pode vir desligada | ligar, como abaixo |

## Qual modelo a Unreal aceita

| Modelo | Situação |
|---|---|
| Servidor manda, com previsão | é o que ela faz. Siga com ela |
| Um jogador hospeda | *listen server*, sem código a mais |
| Turnos, cartas | RPC e variável replicada; ou nenhum dos dois, e um servidor web |
| Habilidades com previsão e custo | o plugin *Gameplay Ability System* já prevê e desfaz |
| Física prevista, voo, veículo | *Mover*, com o *Network Prediction* ou a física em rede do Chaos. Na 5.9, [ainda Experimental](https://dev.epicgames.com/documentation/en-us/unreal-engine/mover-in-unreal-engine) (aberta em 30/12/2026) |
| Luta 1 contra 1 com rollback, ou mil unidades em lockstep | não vem pronto. A simulação fica fora dos atores, em C++ seu, com inteiros ou `float` controlado, e a Unreal só desenha |

As linhas de habilidades e de rollback são conhecimento da área.

## Relógio adulterado

Quem acelera o próprio jogo manda mais passos por segundo. O movimento já calcula boa parte com o relógio do servidor, segundo a [página do movimento em rede](https://dev.epicgames.com/documentation/en-us/unreal-engine/understanding-networked-movement-in-the-character-movement-component-for-unreal-engine), e tem uma cobrança para o que sobra. Em `Config/DefaultGame.ini`:

```text
[/Script/Engine.GameNetworkManager]
bMovementTimeDiscrepancyDetection=true
bMovementTimeDiscrepancyResolution=true
MovementTimeDiscrepancyMaxTimeMargin=0.25
MovementTimeDiscrepancyMinTimeMargin=-0.25
```

Os nomes foram lidos em [`AGameNetworkManager`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/AGameNetworkManager) (as duas páginas abertas em 30/12/2026). Que as duas primeiras venham desligadas de fábrica, e a margem de 0,25 s, são conhecimento: confira no `BaseGame.ini` da sua versão. Teste com 10% de perda depois de ligar: cobrança apertada pune ping ruim.

## O passado de um corpo

```cpp demo/unreal/LinhaDoTempo.h#linha
#pragma once
#include "CoreMinimal.h"

struct FInstante
{
    double Quando = 0.; // s, no relógio do servidor
    FVector Onde = FVector::ZeroVector;
    double Giro = 0.;   // graus
};

/** Onde um corpo esteve. Serve dos dois lados: o cliente mostra os outros um pouco no passado, e o servidor volta o alvo para conferir um tiro. */
struct FLinhaDoTempo
{
    double Guarda = 0.5;      // s de passado
    double Parado = 0.25;     // s sem notícia: ele estava quieto, e não deslizando devagar
    double Passo = 1. / 30.;  // s entre duas notícias

    void Anotar(const FInstante& Novo)
    {
        if (!Pontos.IsEmpty())
        {
            FInstante Antes = Pontos.Last();
            if (!(Novo.Quando > Antes.Quando)) { return; } // repetido, ou fora de ordem
            if (Novo.Quando - Antes.Quando > Parado) { Antes.Quando = Novo.Quando - Passo; Pontos.Add(Antes); }
        }
        Pontos.Add(Novo);
        while (Pontos.Num() > 2 && Pontos[1].Quando < Novo.Quando - Guarda) { Pontos.RemoveAt(0); }
    }

    bool Vazia() const { return Pontos.IsEmpty(); }

    /** Fora do que foi guardado, devolve a ponta mais próxima: parar no lugar errado incomoda menos do que inventar movimento. */
    FInstante Em(double Quando) const
    {
        check(!Vazia());
        int32 i = Pontos.Num() - 1;
        while (i > 0 && Pontos[i - 1].Quando > Quando) { i--; }
        const FInstante& B = Pontos[i];
        if (i == 0 || Quando >= B.Quando) { return B; }
        const FInstante& A = Pontos[i - 1];
        const double T = (Quando - A.Quando) / (B.Quando - A.Quando);
        return {Quando, FMath::Lerp(A.Onde, B.Onde, T), A.Giro + FMath::FindDeltaAngleDegrees(A.Giro, B.Giro) * T}; // de 359 para 1 grau anda 2, e não 358
    }

private:
    TArray<FInstante> Pontos; // em ordem de tempo
};
```

`Parado` resolve um defeito que aparece tarde: o servidor não manda nada de quem está quieto. Sem essa linha, o objeto que arranca depois de 5 s parado é desenhado no meio do caminho entre uma notícia de 5 s atrás e a de agora, e salta.

## Elevador, barco, drone: 100 ms no passado

Com *Replicate Movement* ligado, um ator que não é `Character` pula para cada posição que chega. O tranco se vê com o servidor a 30 por segundo.

```cpp demo/unreal/ObjetoInterpolado.h#interpolado
#pragma once
#include "CoreMinimal.h"
#include "Engine/NetSerialization.h"
#include "GameFramework/Actor.h"
#include "LinhaDoTempo.h"
#include "ObjetoInterpolado.generated.h"

/** Uma notícia do servidor. Os três campos chegam juntos, porque estão na mesma struct. */
USTRUCT()
struct FNoticiaDeLugar
{
    GENERATED_BODY()

    UPROPERTY() double Quando = 0.;
    UPROPERTY() FVector_NetQuantize10 Onde;
    UPROPERTY() float Giro = 0.f;
};

/** Para o que o servidor move e não é Character: elevador, barco, drone, caixa empurrada. No servidor, mova como quiser; nos clientes, ele desliza. */
UCLASS()
class AObjetoInterpolado : public AActor
{
    GENERATED_BODY()
public:
    AObjetoInterpolado();
    virtual void Tick(float Dt) override;
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

protected:
    UPROPERTY(EditDefaultsOnly, Category = "Rede") double Atraso = 0.1; // s

private:
    UFUNCTION() void OnRep_Noticia();

    UPROPERTY(ReplicatedUsing = OnRep_Noticia) FNoticiaDeLugar Noticia;
    FLinhaDoTempo Linha;
};
```

```cpp demo/unreal/ObjetoInterpolado.cpp#interpolado-corpo
#include "ObjetoInterpolado.h"
#include "Engine/World.h"
#include "GameFramework/GameStateBase.h"
#include "Net/UnrealNetwork.h"

AObjetoInterpolado::AObjetoInterpolado()
{
    PrimaryActorTick.bCanEverTick = true;
    PrimaryActorTick.TickGroup = TG_PostPhysics;
    bReplicates = true;
    SetReplicateMovement(false); // o da engine escreveria por cima, sem suavizar
    SetNetUpdateFrequency(30.f);
}

void AObjetoInterpolado::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(AObjetoInterpolado, Noticia);
}

void AObjetoInterpolado::OnRep_Noticia() { Linha.Anotar({Noticia.Quando, Noticia.Onde, Noticia.Giro}); }

void AObjetoInterpolado::Tick(float Dt)
{
    Super::Tick(Dt);
    const AGameStateBase* Quadro = GetWorld()->GetGameState();
    if (!Quadro) { return; }
    const double Agora = Quadro->GetServerWorldTimeSeconds();
    if (HasAuthority())
    {
        const FVector Onde = GetActorLocation(); const float Giro = static_cast<float>(GetActorRotation().Yaw);
        if (Onde.Equals(Noticia.Onde, 0.1) && FMath::IsNearlyEqual(Giro, Noticia.Giro, 0.1f)) { return; } // parado não gasta rede
        Noticia.Quando = Agora; Noticia.Onde = Onde; Noticia.Giro = Giro;
    }
    else if (!Linha.Vazia())
    {
        const FInstante La = Linha.Em(Agora - Atraso);
        SetActorLocationAndRotation(La.Onde, FRotator(0., La.Giro, 0.));
    }
}
```

Copie `LinhaDoTempo.h` e `ObjetoInterpolado`, faça um Blueprint filho com a malha, e mova o ator **só no servidor**, com *Switch Has Authority* se for em Blueprint.

Medido nos testes, um barco a 8 m/s, servidor a 30 por segundo, tela a 60, atraso da rede variando 20 ms:

| | Sem perda | Trancos em 10 minutos, com 5% de perda |
|---|---|---|
| sem interpolar | um quadro parado, um de 27 cm | 17.048 |
| 50 ms no passado | 13,3 cm em todo quadro | 444 |
| **100 ms no passado** | 13,3 cm em todo quadro | **3** |

Tranco é um quadro com mais de 20 cm.

**Plataforma que o jogador pisa:** 100 ms de atraso fazem o pé flutuar. Se o caminho é fixo, não replique nada: calcule a posição pelo `GetServerWorldTimeSeconds()` nas duas pontas, e as duas dão o mesmo lugar.

## O tiro em alvo que corre

O atirador mira onde **vê** o alvo, que é onde ele estava meio ping atrás, e o pedido leva outro meio ping para chegar. A 6 m/s e 100 ms, são 60 cm: quase dois raios da cápsula. O servidor guarda meio segundo de posições e confere o tiro no instante que o atirador via.

```cpp demo/unreal/TiroNoPassado.h#passado
#pragma once
#include "CoreMinimal.h"

struct FTiroNoPassado
{
    double Limite = 0.2; // s. Maior, quem tem ping ruim mata gente que já se escondeu

    /** O cliente diz que instante estava vendo. Mentira, futuro e NaN caem dentro do limite. */
    double Instante(double Viu, double Agora) const { return Viu >= Agora - Limite ? FMath::Min(Viu, Agora) : Agora - Limite; }

    /** O tiro passa pela cápsula em pé? Ponto é onde ele entra nela. */
    static bool Toca(const FVector& De, const FVector& Ate, const FVector& Centro, double Raio, double MeiaAltura, FVector& Ponto)
    {
        const FVector Eixo(0., 0., FMath::Max(0., MeiaAltura - Raio)); // sem as duas pontas redondas
        FVector NoTiro = FVector::ZeroVector, NoEixo = FVector::ZeroVector;
        FMath::SegmentDistToSegmentSafe(De, Ate, Centro - Eixo, Centro + Eixo, NoTiro, NoEixo);
        const double Sobra = Raio * Raio - FVector::DistSquared(NoTiro, NoEixo);
        if (Sobra < 0.) { return false; }
        Ponto = NoTiro - (Ate - De).GetSafeNormal() * FMath::Min(FMath::Sqrt(Sobra), FVector::Dist(De, NoTiro));
        return true;
    }
};
```

```cpp demo/unreal/HistoricoDoCorpo.h#historico
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Engine/HitResult.h"
#include "LinhaDoTempo.h"
#include "HistoricoDoCorpo.generated.h"

/** Ponha em todo personagem que leva tiro. Só trabalha no servidor. */
UCLASS(ClassGroup = (Rede), meta = (BlueprintSpawnableComponent))
class UHistoricoDoCorpo : public UActorComponent
{
    GENERATED_BODY()
public:
    UHistoricoDoCorpo();
    virtual void TickComponent(float Dt, ELevelTick Tipo, FActorComponentTickFunction* Funcao) override;

    /** Em quem o tiro pega, com cada corpo onde o atirador o via. Viu é o GetServerWorldTimeSeconds da máquina dele. */
    static FHitResult Acertado(const UWorld* Mundo, const FVector& De, const FVector& Ate, double Viu, const AActor* Atirador);

protected:
    virtual void BeginPlay() override;

private:
    FLinhaDoTempo Linha;
};
```

```cpp demo/unreal/HistoricoDoCorpo.cpp#historico-corpo
#include "HistoricoDoCorpo.h"
#include "Components/CapsuleComponent.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/Character.h"
#include "GameFramework/GameStateBase.h"
#include "TiroNoPassado.h"

UHistoricoDoCorpo::UHistoricoDoCorpo()
{
    PrimaryComponentTick.bCanEverTick = true;
    PrimaryComponentTick.TickGroup = TG_PostPhysics; // depois de todo mundo andar
}

void UHistoricoDoCorpo::BeginPlay()
{
    Super::BeginPlay();
    SetComponentTickEnabled(GetOwner()->HasAuthority());
}

void UHistoricoDoCorpo::TickComponent(float Dt, ELevelTick Tipo, FActorComponentTickFunction* Funcao)
{
    Super::TickComponent(Dt, Tipo, Funcao);
    if (const AGameStateBase* Quadro = GetWorld()->GetGameState()) { Linha.Anotar({Quadro->GetServerWorldTimeSeconds(), GetOwner()->GetActorLocation()}); }
}

FHitResult UHistoricoDoCorpo::Acertado(const UWorld* Mundo, const FVector& De, const FVector& Ate, double Viu, const AActor* Atirador)
{
    // Primeiro o cenário, que não volta no tempo. Personagem, de fábrica, não para um traço de Visibility.
    FHitResult Melhor;
    if (!Mundo->LineTraceSingleByChannel(Melhor, De, Ate, ECC_Visibility, FCollisionQueryParams(TEXT("NoPassado"), false, Atirador))) { Melhor.ImpactPoint = Ate; }
    const AGameStateBase* Quadro = Mundo->GetGameState();
    const double Instante = FTiroNoPassado().Instante(Viu, Quadro ? Quadro->GetServerWorldTimeSeconds() : 0.);

    for (TActorIterator<ACharacter> Corpo(Mundo); Corpo; ++Corpo)
    {
        const UHistoricoDoCorpo* Dele = *Corpo == Atirador ? nullptr : Corpo->FindComponentByClass<UHistoricoDoCorpo>();
        UCapsuleComponent* Capsula = Corpo->GetCapsuleComponent();
        if (!Dele || Dele->Linha.Vazia() || Capsula->GetCollisionEnabled() == ECollisionEnabled::NoCollision) { continue; } // sem colisão: já morreu
        FVector Ponto = FVector::ZeroVector;
        if (FTiroNoPassado::Toca(De, Melhor.ImpactPoint, Dele->Linha.Em(Instante).Onde, Capsula->GetScaledCapsuleRadius(), Capsula->GetScaledCapsuleHalfHeight(), Ponto))
        {
            Melhor = FHitResult(*Corpo, Capsula, Ponto, (De - Ate).GetSafeNormal()); // o próximo só vence se estiver na frente deste
        }
    }
    return Melhor;
}
```

1. Copie `LinhaDoTempo.h`, `TiroNoPassado.h` e `HistoricoDoCorpo`, e ponha o componente em todo personagem que leva tiro.
2. No cliente, mande no RPC `GetWorld()->GetGameState()->GetServerWorldTimeSeconds()`: é o relógio do servidor que ele enxerga.
3. No servidor, troque o `LineTraceSingleByChannel` da arma por `UHistoricoDoCorpo::Acertado`. Em `unreal-replication`, a arma já manda a hora e tem o lugar da troca, a função `Acertar`.

Medido nos testes, com alvo a 6 m/s cruzando a 20 m, servidor a 30 por segundo e o atirador mirando no meio do que vê:

| Ping | Sem voltar | Voltando até 0,2 s |
|---|---|---|
| 100 ms | erra | acerta |
| 200 ms | erra | acerta |
| 300 ms | erra | erra: passou do limite |

O limite é uma escolha de justiça. Maior, quem tem ping ruim acerta, e quem já se escondeu morre atrás da parede. Um cliente que mente a hora ganha no máximo esses 0,2 s.

Só as posições voltam. Porta, caixa e agachar são os de agora, e a cápsula fica em pé. Para acerto na cabeça, guarde também a altura dela.

Projétil que voa devagar não usa isso: todos o veem vir, e o servidor resolve no presente.

## Conferir no editor

- *Play As Client* com 2 jogadores e 100 ms: atire 20 vezes em quem cruza a 6 m/s, mirando no meio dele. Quase todos acertam. Ponha `Limite` em 0 e repita: quase todos erram.
- `p.NetShowCorrections 1` no console do cliente: andando sem mexer no componente de movimento, quase nada de vermelho.
- Olhe o barco de um cliente, com 5% de perda, por um minuto: nenhum tranco visível. Compare com *Replicate Movement*.
- *Session Frontend*: `Forja.NoPassado`.

## Só na Unreal

- **O dedicado roda a 30 por segundo** (`NetServerMaxTickRate`). O histórico tem um ponto a cada 33 ms, e a interpolação entre eles basta.
- **Personagem visto por outros** é empurrado na direção em que andava até a próxima notícia. O que se vê fica perto do que o servidor sabia meio ping atrás, e não exatamente nele: um tiro ou outro na beirada do corpo ainda erra.
- **`GetWorld()->GetTimeSeconds()` no cliente** é outro relógio, que começou quando ele entrou. No RPC vai o do *Game State*.
- **Somar a previsão com `SetActorLocation` no `OnRep`** do próprio personagem: o componente de movimento já faz isso, e os dois brigam.
- **Teleporte** (`TeleportTo`, no servidor) aparece como deslize no `AObjetoInterpolado`. Se ele teleporta, ponha um contador em `FNoticiaDeLugar` e, quando ele mudar, faça `Linha = FLinhaDoTempo();` antes de anotar.
