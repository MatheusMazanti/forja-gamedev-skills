# Tiro pedido por RPC e validado no servidor

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9.

Quem atira vê o clarão na hora. O servidor confere o pedido, traça de novo, aplica o dano e avisa os outros. O cliente nunca diz em quem acertou.

## As regras

```cpp demo/unreal/RegrasDoPedido.h#regras
#pragma once
#include "CoreMinimal.h"

/** Um pedido a cada Intervalo. A Folga perdoa o que a rede juntou em um pacote só, sem deixar ninguém guardar tiro para depois. */
struct FCadencia
{
    double Intervalo; // s
    double Folga;     // s: um quadro a 30 por segundo na máquina de quem joga; mais no servidor

    explicit FCadencia(double InIntervalo = 0.1, double InFolga = 0.034) : Intervalo(InIntervalo), Folga(InFolga) {}

    bool Passa(double Agora)
    {
        if (!(Agora >= Proximo - Folga)) { return false; }
        Proximo = FMath::Max(Proximo, Agora) + Intervalo;
        return true;
    }

private:
    double Proximo = 0.;
};

/** Até onde o servidor aceita que as coisas não batam. O corpo que ele vê está atrasado, e mais ainda quando corre. Escrito para NaN não passar. */
struct FDistanciaPermitida
{
    double Fixa = 60.;   // cm: câmera, agachar, arredondamento
    double Atraso = 0.2; // s de movimento que o servidor ainda pode não ter recebido

    bool Vale(double Distancia, double Limite, double Velocidade) const { return Distancia <= Limite + Fixa + Velocidade * Atraso; }
};

struct FPedidoDeTiro { FVector Origem = FVector::ZeroVector, Direcao = FVector::ZeroVector; };          // o que o cliente diz
struct FCorpoNoServidor { FVector Olhos = FVector::ZeroVector, Mira = FVector::ZeroVector, Velocidade = FVector::ZeroVector; }; // o que o servidor sabe

enum class ERecusaDeTiro : uint8 { Nenhuma, Direcao, Origem, Angulo, Cadencia };

struct FRegrasDoTiro
{
    FCadencia Cadencia{0.1, 0.15};
    FDistanciaPermitida Distancia;
    double Desvio = 60.;    // graus entre o tiro e a mira que o servidor conhece
    double Alcance = 10000.; // cm

    ERecusaDeTiro Julgar(const FPedidoDeTiro& Pedido, const FCorpoNoServidor& Corpo, double Agora)
    {
        const FVector Direcao = Pedido.Direcao.GetSafeNormal();
        if (!(Direcao.SizeSquared() > 0.5)) { return ERecusaDeTiro::Direcao; }
        if (!Distancia.Vale(FVector::Dist(Pedido.Origem, Corpo.Olhos), 0., Corpo.Velocidade.Size())) { return ERecusaDeTiro::Origem; }
        if (!((Direcao | Corpo.Mira.GetSafeNormal()) >= FMath::Cos(FMath::DegreesToRadians(Desvio)))) { return ERecusaDeTiro::Angulo; }
        return Cadencia.Passa(Agora) ? ERecusaDeTiro::Nenhuma : ERecusaDeTiro::Cadencia; // por último: pedido recusado não gasta a vez do próximo
    }
};
```

Cada número tem um motivo:

- **Folga de 0,15 s:** a rede entrega dois tiros juntos. Sem folga, que é o que faz `if (Agora - Ultimo < Intervalo) return;`, o servidor recusou 212 de 600 tiros honestos no teste. A folga não acumula: depois de um minuto parado, a rajada rende 2.
- **Origem:** o corpo no servidor está atrasado de meio ping, e mais quando um pacote se perde. Por isso a distância cresce com a velocidade que o **servidor** conhece.
- **Ângulo de 60 graus:** a mira também chega atrasada. Aperte para 30 e quem vira rápido com o mouse perde tiro. O teste só impede atirar para trás: contra mira automática, ele não faz nada.

## A arma

```cpp demo/unreal/ArmaEmRede.h#arma
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Engine/HitResult.h"
#include "Engine/NetSerialization.h"
#include "RegrasDoPedido.h"
#include "ArmaEmRede.generated.h"

DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FAoDispararEmRede, FVector, De, FVector, Ate);

UCLASS(ClassGroup = (Rede), meta = (BlueprintSpawnableComponent))
class UArmaEmRede : public UActorComponent
{
    GENERATED_BODY()
public:
    UArmaEmRede();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

    /** Chame a cada quadro com o botão apertado: a cadência está aqui dentro. */
    UFUNCTION(BlueprintCallable, Category = "Arma") void Atirar();
    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly, Category = "Arma") void Municiar(int32 Quantas) { Balas += FMath::Max(0, Quantas); }

    /** Clarão, som e rastro. Quem atira ouve na hora; os outros, quando o servidor confirma. */
    UPROPERTY(BlueprintAssignable, Category = "Arma") FAoDispararEmRede AoDisparar;

protected:
    virtual void BeginPlay() override;

    /** Só no servidor. Viu é o relógio do servidor que o atirador enxergava: serve para voltar os alvos no tempo. */
    virtual FHitResult Acertar(const FVector& De, const FVector& Ate, double Viu) const;

    UPROPERTY(EditDefaultsOnly, Category = "Arma") float Dano = 20.f;
    UPROPERTY(EditDefaultsOnly, Category = "Arma") float TirosPorSegundo = 10.f;
    UPROPERTY(EditDefaultsOnly, Replicated, BlueprintReadOnly, Category = "Arma") int32 Balas = 30;

private:
    UFUNCTION(Server, Reliable, WithValidation) void ServerAtirar(const FVector_NetQuantize& Origem, const FVector_NetQuantizeNormal& Direcao, double Viu);
    UFUNCTION(NetMulticast, Unreliable) void MulticastDisparo(const FVector_NetQuantize& De, const FVector_NetQuantize& Ate);
    FHitResult Tracar(const FVector& De, const FVector& Ate) const;

    FRegrasDoTiro Regras;  // no servidor
    FCadencia NaMao;       // na máquina de quem joga
};
```

```cpp demo/unreal/ArmaEmRede.cpp#arma-corpo
#include "ArmaEmRede.h"
#include "Engine/World.h"
#include "GameFramework/DamageType.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/GameplayStatics.h"
#include "Net/UnrealNetwork.h"
#include "Relogio.h"
#include "VidaEmRede.h"

DEFINE_LOG_CATEGORY_STATIC(LogArmaEmRede, Log, All);

UArmaEmRede::UArmaEmRede() { SetIsReplicatedByDefault(true); }

void UArmaEmRede::BeginPlay()
{
    Super::BeginPlay();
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
    if (!Controle || !Controle->IsLocalController() || Balas <= 0 || UVidaEmRede::Morto(Corpo) || !NaMao.Passa(GetWorld()->GetTimeSeconds())) { return; }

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
    if (!Corpo || Balas <= 0 || UVidaEmRede::Morto(Corpo)) { return; }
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

void UArmaEmRede::MulticastDisparo_Implementation(const FVector_NetQuantize& De, const FVector_NetQuantize& Ate)
{
    const APawn* Corpo = Cast<APawn>(GetOwner());
    if (Corpo && !Corpo->IsLocallyControlled() && !Corpo->IsNetMode(NM_DedicatedServer)) { AoDisparar.Broadcast(De, Ate); } // quem atirou já viu
}
```

`AoDisparar` é o evento da aparência: no Blueprint, toque o som, o clarão e o rastro de `De` até `Ate`. A bala que a tela mostra pode atravessar alguém que o servidor não acertou. Marque o acerto (som, número de dano) quando `AoMudar` da vida do alvo chegar, e não quando a tela achar que acertou.

## Alvo que corre

Com 100 ms de ping, um alvo a 6 m/s está 60 cm à frente do que o atirador vê: o tiro certeiro erra. `Viu` já vai no RPC para isso. Copie `LinhaDoTempo.h`, `TiroNoPassado.h` e `HistoricoDoCorpo` da skill `multiplayer-netcode`, ponha um `UHistoricoDoCorpo` em cada personagem, e troque o corpo de `Acertar` em `ArmaEmRede.cpp`, com `#include "HistoricoDoCorpo.h"` no alto (não executado aqui):

```cpp
FHitResult UArmaEmRede::Acertar(const FVector& De, const FVector& Ate, double Viu) const { return UHistoricoDoCorpo::Acertado(GetWorld(), De, Ate, Viu, GetOwner()); }
```

## Outras armas

| Arma | O que muda |
|---|---|
| Espingarda | mande um RPC só, com a semente do sorteio. Os dois lados sorteiam os mesmos chumbos com `FRandomStream` |
| Projétil lento | no servidor, crie um ator replicado, em vez de traçar. Na tela de quem atira, mostre um falso até o verdadeiro chegar |
| Golpe corpo a corpo | o mesmo pedido, com alcance curto. No servidor, uma esfera na frente do corpo. Os tempos do golpe estão em `combat-system` |
| Metralhadora de 20 tiros por segundo | comece e pare por RPC, e deixe o servidor atirar no tempo dele |
| Inimigo | já está no servidor: chame o traço direto, sem RPC |

## Conferir no editor

- Como cliente, com 100 ms: o clarão sai no quadro do aperto, e a vida do alvo cai uns 100 ms depois.
- Segure o botão por 10 s: 100 tiros, a 30 e a 144 quadros (`t.MaxFPS`).
- Encoste em uma parede fina e atire: quem está do outro lado não leva.
- Com 500 ms e 10% de perda, ninguém cai da partida. Se cair, há um `_Validate` recusando o que não devia.

## Só na Unreal

- **`_Validate` que confere cadência ou distância** desconecta quem tem ping ruim.
- **`GetControlRotation()` do corpo de outro jogador, em um cliente,** não é a mira dele: use `GetBaseAimRotation()`. No servidor, os dois servem.
- **`NetMulticast` `Unreliable` tem limite de 2 por ator a cada atualização** (`net.MaxRPCPerNetUpdate`). Arma muito rápida perde clarões nas telas dos outros. Replique um contador de disparos, em vez de mandar um RPC por bala.
- **`Balas` na tela de quem atira chega atrasada,** e ele pode ver um clarão a mais no fim do pente. Mostre na tela um contador seu e corrija quando o do servidor chegar.
- **`FVector_NetQuantize` arredonda para 1 cm** e só vai até 10 km da origem. `FVector_NetQuantize10` guarda uma casa a mais.
