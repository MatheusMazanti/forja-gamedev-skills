# A partida em código: vida, morte, placar

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9, com o sistema de replicação padrão.

## O projeto

Copie `demo/unreal/` para `Source/<SeuJogo>/`, sem `SalaOnline`, que só entra com o plugin *Online Subsystem* ([salas-e-fases.md](salas-e-fases.md)). Os arquivos se incluem uns aos outros. Para tirar uma parte:

| Não quer | Apague | E as linhas dela em |
|---|---|---|
| tiro ([tiro.md](tiro.md)) | `ArmaEmRede` | `PersonagemDaPartida` |
| porta e itens ([porta-e-bolsa.md](porta-e-bolsa.md)) | `MaosEmRede`, `ObjetoDeUso.h`, `PortaNoTempo.h`, `PortaEmRede`, `ItemEmRede` | `PersonagemDaPartida` e `ServerLargar`, na bolsa |
| bolsa | `BolsaEmRede`, `ListaDaBolsa.cpp`, `ItemEmRede` | `JogadorDaPartida` |
| renascer | `ModoDaPartida` | o fim de `AoLevarDano`, em `VidaEmRede.cpp`, e `FellOutOfWorld`, em `PersonagemDaPartida` |

Um teste (`*Testes.cpp`) sai junto com a parte dele.

Em `Source/<SeuJogo>/<SeuJogo>.Build.cs` (não executado aqui):

```text
PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "NetCore" });
// Só com SalaOnline, e com o plugin Online Subsystem ligado no .uproject:
// PublicDependencyModuleNames.AddRange(new string[] { "OnlineSubsystem", "OnlineSubsystemUtils" });
```

`NetCore` é o módulo do Fast Array. Sem ele, o código compila e não liga.

Os testes (`*Testes.cpp`) vão para o mesmo módulo e aparecem no *Session Frontend* como `Forja.Rede`.

## A conta da vida

```cpp demo/unreal/RegraDeVida.h#regra-vida
#pragma once
#include "CoreMinimal.h"

/** Quanto sobra depois de um golpe. Só o servidor chama. Morto não apanha nem se cura: quem devolve a vida é o corpo novo. */
struct FRegraDeVida
{
    float Maxima = 100.f;
    double Protecao = 2.; // s sem levar dano depois de nascer

    float Ferir(float Vida, float Dano, double SegundosDeVida) const
    {
        const bool bVale = Dano > 0.f && Vida > 0.f && SegundosDeVida >= Protecao; // NaN não passa
        return bVale ? FMath::Max(0.f, Vida - Dano) : Vida;
    }
    float Curar(float Vida, float Quanto) const { return Quanto > 0.f && Vida > 0.f ? FMath::Min(Maxima, Vida + Quanto) : Vida; }

    /** A mudança que cruza o zero acontece uma vez, mesmo com dois golpes no mesmo quadro. */
    static bool MorreuAgora(float Antes, float Agora) { return Antes > 0.f && Agora <= 0.f; }
};
```

## A vida, em um componente

A morte não é outra variável. Se `Vida` e `bMorto` viajassem separados, um cliente poderia tocar a morte com a barra ainda em 20.

```cpp demo/unreal/VidaEmRede.h#vida
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "RegraDeVida.h"
#include "VidaEmRede.generated.h"

class UDamageType;

DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FAoMudarVidaEmRede, float, Agora, float, Antes);

/** Serve no jogador, no inimigo e no barril. A morte não é outra variável: é a vida em zero. Assim as duas nunca chegam separadas. */
UCLASS(ClassGroup = (Rede), meta = (BlueprintSpawnableComponent))
class UVidaEmRede : public UActorComponent
{
    GENERATED_BODY()
public:
    UVidaEmRede();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

    static bool Morto(const AActor* Quem);
    UFUNCTION(BlueprintPure, Category = "Vida") float Quanta() const { return Vida; }
    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly, Category = "Vida") void Curar(float Quanto);

    /** Em todas as máquinas. A barra de vida, o som e a queda do corpo ligam aqui. */
    UPROPERTY(BlueprintAssignable, Category = "Vida") FAoMudarVidaEmRede AoMudar;

protected:
    virtual void BeginPlay() override;

private:
    UFUNCTION() void AoLevarDano(AActor* Ferido, float Dano, const UDamageType* Tipo, AController* Quem, AActor* Causa);
    UFUNCTION() void OnRep_Vida(float Antes); // a engine entrega o valor velho

    UPROPERTY(ReplicatedUsing = OnRep_Vida) float Vida = 100.f;
    FRegraDeVida Regra;
    double NasceuEm = 0.;
};
```

```cpp demo/unreal/VidaEmRede.cpp#vida-corpo
#include "VidaEmRede.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "ModoDaPartida.h"
#include "Net/UnrealNetwork.h"

UVidaEmRede::UVidaEmRede() { SetIsReplicatedByDefault(true); }

void UVidaEmRede::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(UVidaEmRede, Vida);
}

void UVidaEmRede::BeginPlay()
{
    Super::BeginPlay();
    if (!GetOwner()->HasAuthority()) { return; }
    NasceuEm = GetWorld()->GetTimeSeconds();
    GetOwner()->OnTakeAnyDamage.AddDynamic(this, &UVidaEmRede::AoLevarDano); // ApplyDamage e ApplyPointDamage chegam aqui
}

bool UVidaEmRede::Morto(const AActor* Quem)
{
    const UVidaEmRede* Dele = Quem ? Quem->FindComponentByClass<UVidaEmRede>() : nullptr;
    return Dele && Dele->Vida <= 0.f;
}

void UVidaEmRede::AoLevarDano(AActor* Ferido, float Dano, const UDamageType* Tipo, AController* Quem, AActor* Causa)
{
    const float Antes = Vida;
    Vida = Regra.Ferir(Vida, Dano, GetWorld()->GetTimeSeconds() - NasceuEm);
    if (Vida == Antes) { return; }
    OnRep_Vida(Antes); // o OnRep não roda no servidor: sem esta linha, quem hospeda não vê ninguém cair
    const APawn* Corpo = Cast<APawn>(GetOwner());
    AModoDaPartida* Modo = GetWorld()->GetAuthGameMode<AModoDaPartida>();
    if (Corpo && Modo && FRegraDeVida::MorreuAgora(Antes, Vida)) { Modo->Morreu(Corpo->GetController(), Quem); }
}

void UVidaEmRede::Curar(float Quanto)
{
    const float Antes = Vida;
    Vida = Regra.Curar(Vida, Quanto);
    if (Vida != Antes) { OnRep_Vida(Antes); }
}

void UVidaEmRede::OnRep_Vida(float Antes) { AoMudar.Broadcast(Vida, Antes); }
```

Dano entra por `UGameplayStatics::ApplyDamage` ou `ApplyPointDamage`, chamados **no servidor**. No cliente, o componente não ouve dano nenhum.

## O personagem

```cpp demo/unreal/PersonagemDaPartida.h#personagem
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "PersonagemDaPartida.generated.h"

class UArmaEmRede;
class UDamageType;
class UMaosEmRede;
class UVidaEmRede;

/** Se o projeto já tem o APersonagemEmRede de unreal-character-input, troque ACharacter por ele aqui e no construtor. */
UCLASS()
class APersonagemDaPartida : public ACharacter
{
    GENERATED_BODY()
public:
    APersonagemDaPartida();
    virtual void FellOutOfWorld(const UDamageType& Tipo) override;

protected:
    virtual void BeginPlay() override;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Rede") TObjectPtr<UVidaEmRede> Vida;
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Rede") TObjectPtr<UArmaEmRede> Arma;
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Rede") TObjectPtr<UMaosEmRede> Maos;

private:
    UFUNCTION() void AoMudarVida(float Agora, float Antes);
    void Cair();
};
```

```cpp demo/unreal/PersonagemDaPartida.cpp#personagem-corpo
#include "PersonagemDaPartida.h"
#include "ArmaEmRede.h"
#include "Components/CapsuleComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "MaosEmRede.h"
#include "ModoDaPartida.h"
#include "VidaEmRede.h"

APersonagemDaPartida::APersonagemDaPartida()
{
    Vida = CreateDefaultSubobject<UVidaEmRede>(TEXT("Vida"));
    Arma = CreateDefaultSubobject<UArmaEmRede>(TEXT("Arma"));
    Maos = CreateDefaultSubobject<UMaosEmRede>(TEXT("Maos"));
}

void APersonagemDaPartida::BeginPlay()
{
    Super::BeginPlay();
    Vida->AoMudar.AddDynamic(this, &APersonagemDaPartida::AoMudarVida);
    if (UVidaEmRede::Morto(this)) { Cair(); } // quem entra agora recebe a vida antes do BeginPlay, e perderia o aviso
}

void APersonagemDaPartida::AoMudarVida(float Agora, float Antes)
{
    if (FRegraDeVida::MorreuAgora(Antes, Agora)) { Cair(); }
}

// Abaixo do Kill Z, a engine destrói o corpo sem passar por dano. Sem isto, ninguém conta a morte nem pede outro corpo.
void APersonagemDaPartida::FellOutOfWorld(const UDamageType& Tipo)
{
    AModoDaPartida* Modo = GetWorld()->GetAuthGameMode<AModoDaPartida>(); // nulo no cliente
    if (Modo && !UVidaEmRede::Morto(this)) { Modo->Morreu(GetController(), nullptr); }
    Super::FellOutOfWorld(Tipo);
}

// Roda em cada máquina, com a física de cada uma: os corpos caem parecidos, e não iguais.
void APersonagemDaPartida::Cair()
{
    GetCharacterMovement()->DisableMovement();
    GetCapsuleComponent()->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    GetMesh()->SetCollisionProfileName(TEXT("Ragdoll"));
    GetMesh()->SetSimulatePhysics(true); // a malha precisa de um Physics Asset
}
```

## As regras: morrer, contar, renascer

```cpp demo/unreal/ModoDaPartida.h#modo
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "ModoDaPartida.generated.h"

/** As regras. Só existe no servidor: em um cliente, GetAuthGameMode devolve nulo. */
UCLASS()
class AModoDaPartida : public AGameModeBase
{
    GENERATED_BODY()
public:
    AModoDaPartida();
    void Morreu(AController* Morto, AController* Quem);

protected:
    virtual void StartPlay() override;
    virtual bool ShouldSpawnAtStartSpot(AController* Player) override { return false; } // sem isto, cada um renasce sempre no ponto em que entrou

    UPROPERTY(EditDefaultsOnly, Category = "Partida") float EsperaParaRenascer = 3.f; // s
    UPROPERTY(EditDefaultsOnly, Category = "Partida") float Duracao = 600.f;          // s
    UPROPERTY(EditDefaultsOnly, Category = "Partida") FString ProximaFase;            // /Game/Fases/Fase02

private:
    void Renascer(TWeakObjectPtr<AController> Quem);
    void Acabou();
};
```

```cpp demo/unreal/ModoDaPartida.cpp#modo-corpo
#include "ModoDaPartida.h"
#include "Engine/World.h"
#include "GameFramework/Controller.h"
#include "GameFramework/Pawn.h"
#include "JogadorDaPartida.h"
#include "PersonagemDaPartida.h"
#include "QuadroDaPartida.h"
#include "TimerManager.h"

AModoDaPartida::AModoDaPartida()
{
    DefaultPawnClass = APersonagemDaPartida::StaticClass();
    PlayerStateClass = AJogadorDaPartida::StaticClass();
    GameStateClass = AQuadroDaPartida::StaticClass();
    bUseSeamlessTravel = true; // a fase troca sem ninguém se desconectar
}

void AModoDaPartida::StartPlay()
{
    Super::StartPlay();
    if (AQuadroDaPartida* Quadro = GetGameState<AQuadroDaPartida>()) { Quadro->AcabaEm = Quadro->GetServerWorldTimeSeconds() + Duracao; }
    FTimerHandle Fim;
    GetWorldTimerManager().SetTimer(Fim, this, &AModoDaPartida::Acabou, Duracao);
}

void AModoDaPartida::Morreu(AController* Morto, AController* Quem)
{
    if (!Morto) { return; }
    if (AJogadorDaPartida* Dele = Morto->GetPlayerState<AJogadorDaPartida>()) { Dele->ContarMorte(); }
    AJogadorDaPartida* DoOutro = Quem && Quem != Morto ? Quem->GetPlayerState<AJogadorDaPartida>() : nullptr;
    if (DoOutro) { DoOutro->ContarAbate(); }
    if (APawn* Corpo = Morto->GetPawn()) { Corpo->SetLifeSpan(8.f); } // o corpo fica no chão um pouco, e some em todas as máquinas
    if (!Morto->IsPlayerController()) { return; }
    FTimerHandle Volta; // o ponteiro fraco é de propósito: a pessoa pode sair do jogo antes de renascer
    GetWorldTimerManager().SetTimer(Volta, FTimerDelegate::CreateUObject(this, &AModoDaPartida::Renascer, TWeakObjectPtr<AController>(Morto)), FMath::Max(0.01f, EsperaParaRenascer)); // com tempo zero, SetTimer não agenda nada
}

void AModoDaPartida::Renascer(TWeakObjectPtr<AController> Quem)
{
    if (AController* Controle = Quem.Get())
    {
        Controle->UnPossess(); // com o corpo velho ainda preso ao controle, a engine não cria outro
        RestartPlayer(Controle);
    }
}

void AModoDaPartida::Acabou()
{
    if (!ProximaFase.IsEmpty()) { GetWorld()->ServerTravel(ProximaFase + TEXT("?listen")); }
}
```

A engine escolhe um *Player Start* livre ao acaso. Ponha mais pontos do que jogadores. Para nascer longe dos inimigos, sobrescreva `ChoosePlayerStart_Implementation`.

## O placar e a bolsa, que sobrevivem à morte

```cpp demo/unreal/JogadorDaPartida.h#jogador
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/PlayerState.h"
#include "JogadorDaPartida.generated.h"

class UBolsaEmRede;

/** Um por pessoa, em todas as máquinas. Sobrevive à morte do corpo: placar e bolsa moram aqui. */
UCLASS()
class AJogadorDaPartida : public APlayerState
{
    GENERATED_BODY()
public:
    AJogadorDaPartida();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
    void ContarAbate();
    void ContarMorte();

    UPROPERTY(Replicated, BlueprintReadOnly, Category = "Placar") int32 Abates = 0;
    UPROPERTY(Replicated, BlueprintReadOnly, Category = "Placar") int32 Mortes = 0;
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Bolsa") TObjectPtr<UBolsaEmRede> Bolsa;

protected:
    virtual void CopyProperties(APlayerState* Novo) override;
};
```

```cpp demo/unreal/JogadorDaPartida.cpp#jogador-corpo
#include "JogadorDaPartida.h"
#include "BolsaEmRede.h"
#include "Net/UnrealNetwork.h"

DEFINE_LOG_CATEGORY_STATIC(LogJogadorDaPartida, Log, All);

AJogadorDaPartida::AJogadorDaPartida() { Bolsa = CreateDefaultSubobject<UBolsaEmRede>(TEXT("Bolsa")); }

void AJogadorDaPartida::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps); // sem esta linha, somem o nome e o ping
    DOREPLIFETIME(AJogadorDaPartida, Abates);
    DOREPLIFETIME(AJogadorDaPartida, Mortes);
}

void AJogadorDaPartida::ContarAbate() { Abates++; ForceNetUpdate(); }
void AJogadorDaPartida::ContarMorte() { Mortes++; ForceNetUpdate(); }

// Na troca de fase, a engine cria um Player State novo e chama esta função no velho. O que não for copiado aqui se perde.
void AJogadorDaPartida::CopyProperties(APlayerState* Novo)
{
    Super::CopyProperties(Novo);
    if (AJogadorDaPartida* Depois = Cast<AJogadorDaPartida>(Novo))
    {
        Depois->Abates = Abates;
        Depois->Mortes = Mortes;
        Depois->Bolsa->CopiarDe(*Bolsa);
    }
    else { UE_LOG(LogJogadorDaPartida, Warning, TEXT("a fase nova usa outro Player State: placar e bolsa de %s se perderam"), *GetPlayerName()); }
}
```

## O cronômetro e o relógio do servidor

```cpp demo/unreal/QuadroDaPartida.h#quadro
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameStateBase.h"
#include "QuadroDaPartida.generated.h"

/** O que todos precisam saber da partida. O cronômetro viaja uma vez só: a hora em que acaba, no relógio do servidor. */
UCLASS()
class AQuadroDaPartida : public AGameStateBase
{
    GENERATED_BODY()
public:
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
    UFUNCTION(BlueprintPure, Category = "Partida") float Restam() const { return static_cast<float>(FMath::Max(0., AcabaEm - GetServerWorldTimeSeconds())); }

    UPROPERTY(Replicated) double AcabaEm = 0.;
};
```

```cpp demo/unreal/QuadroDaPartida.cpp#quadro-corpo
#include "QuadroDaPartida.h"
#include "Net/UnrealNetwork.h"

void AQuadroDaPartida::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(AQuadroDaPartida, AcabaEm);
}
```

```cpp demo/unreal/Relogio.h#relogio
#pragma once
#include "CoreMinimal.h"
#include "Engine/World.h"
#include "GameFramework/GameStateBase.h"

/** O relógio do servidor, parecido em todas as máquinas. É zero até o Game State chegar ao cliente. */
inline double RelogioDoServidor(const UWorld* Mundo)
{
    const AGameStateBase* Quadro = Mundo ? Mundo->GetGameState() : nullptr;
    return Quadro ? Quadro->GetServerWorldTimeSeconds() : 0.;
}
```

`GetServerWorldTimeSeconds` no cliente fica atrás do servidor em cerca de meio ping. Para porta e cronômetro, isso não se nota. Conhecimento da área: a referência só diz que os dois lados ficam sincronizados.

## No editor

1. Crie um Blueprint filho de `PersonagemDaPartida`, com a malha, um *Physics Asset* e a câmera. Nele, ligue as teclas: atacar chama `Arma → Atirar` a cada quadro (`Triggered`); recarregar chama `Arma → Recarregar`, e usar, `Maos → Usar` (`Started`). A entrada está em `unreal-character-input`.
2. Crie um filho de `JogadorDaPartida` e, no componente `Bolsa`, escolha em `NoChao` o Blueprint do item.
3. Crie um filho de `ModoDaPartida`, troque *Default Pawn Class* e *Player State Class* pelos dois, preencha `ProximaFase`, e escolha esse modo nos *World Settings* da fase.
4. A barra de vida, no Widget, liga em `AoMudar` e lê `Quanta` ao abrir. Quem renasce tem outro corpo e outro componente: ligue de novo em `OnPossessedPawnChanged`, do controle. O placar lê `PlayerArray`, do *Game State*.

Blueprint é o lugar certo para o que é aparência: som, clarão, barra, malha. O que decide fica em C++, porque um nó *Set* em uma variável replicada, no cliente, não dá erro nenhum.

## Conferir no editor

- *Play* com 3 jogadores e *Play As Client*. `showdebug net` mostra o papel do ator olhado.
- Com o jogo rodando, escolha o personagem no *Outliner* e veja *Role* e *Remote Role* nos detalhes. O menu ao lado do *Play* troca de janela.
- Mate um jogador com `ApplyDamage` de 100, chamado no Blueprint da fase com *Switch Has Authority*. As três janelas mostram a queda.
- Pule para fora do mapa, abaixo do *Kill Z* dos *World Settings*: a morte conta, e você volta em 3 s.
- Feche a janela de um jogador morto antes de ele renascer. O log do servidor não tem erro.

## Só na Unreal

- **`BeginPlay` do personagem no cliente acontece com o controle ainda nulo.** Para o que depende dele, use `NotifyControllerChanged`. Para o Player State, `OnRep_PlayerState`.
- **Dano dentro de `NetMulticast`.** Roda em todas as máquinas, e só a do servidor conta: parece funcionar até alguém testar com atraso.
- **`Destroy()` no cliente** em ator replicado não apaga nada no servidor. Quem apaga é ele.
- **`HasAuthority()` no construtor** é verdadeiro em toda máquina: o papel só chega depois. Use `BeginPlay`.
- **Ragdoll não é replicado.** Cada máquina simula o seu, e os corpos param em lugares diferentes. Se o corpo é saqueável, replique uma caixa, e não o corpo.
- **Quem cai e volta perde o placar** com `AGameModeBase`. O `AGameMode` guarda uma cópia, feita por `CopyProperties`, e a devolve inteira. Não copie placar nem bolsa em `OverrideWith`: ele roda na cópia guardada, e o parâmetro é o Player State recém-criado, zerado, embora a referência o chame de antigo (conhecimento; confira em `FindInactivePlayer`, no `GameMode.cpp`). Troque os dois juntos: `AGameMode` com `AGameState`.
