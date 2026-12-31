# Enemy AI na Unreal

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9, sem plugin extra.

| Arquivo | O que faz |
|---|---|
| `VezDeAtacar.h` | limita quantos do grupo atacam juntos |
| `CerebroDoInimigo.h` e `.cpp` | percepção e estados: patrulha, persegue, avisa, bate, procura e volta ao posto |
| `GruposDeInimigos.h` | guarda uma vez para cada nome de grupo; a engine cria sozinha |
| `InimigoPatrulheiro.h` e `.cpp` | o `ACharacter`: ajustes, vida, dano e o estado para a animação |
| `ControladorDoInimigo.h` e `.cpp` | o `AAIController`: raio de visão, `MoveTo`, giro e golpe |

Copie os oito para `Source/<SeuJogo>/`. No `<SeuJogo>.Build.cs`, `PublicDependencyModuleNames` precisa de `Core`, `CoreUObject`, `Engine`, `AIModule`, `NavigationSystem` e `GameplayTasks`.

A regra e os números são os de `scripts/inimigo.mjs`, em centímetros. Os testes em [demo/unreal/InimigoTestes.cpp](../demo/unreal/InimigoTestes.cpp) repetem os dele e cobrem a patrulha, a volta ao posto e o ponto sem acesso. Notar, avisar, bater e descansar foram medidos a 30, 60 e 144 quadros por segundo.

## A vez de atacar

```cpp demo/unreal/VezDeAtacar.h#vez
#pragma once
#include "CoreMinimal.h"

/** Limita quantos do grupo atacam juntos. Uma só para o grupo inteiro. */
class FVezDeAtacar
{
public:
    explicit FVezDeAtacar(int32 InMaximo = 2, float InValidade = 0.5f) : Maximo(InMaximo), Validade(InValidade) {}

    int32 Ocupadas() const { return Donos.Num(); }

    /** Chame em todo passo em que o inimigo quer atacar. Devolve true quando a vez é dele. */
    bool Pedir(const void* Quem, float Dt)
    {
        if (Achar(Quem) != INDEX_NONE) { return true; }
        for (int32 i = Donos.Num() - 1; i >= 0; i--)
        {
            // Um dono destruído não avisa ninguém. Se ele parou de agir enquanto outro espera, a vez volta para a fila.
            const float Parado = Donos[i].Espera.FindRef(Quem) + Dt;
            Donos[i].Espera.Add(Quem, Parado);
            if (Parado > Validade) { Donos.RemoveAt(i); }
        }
        if (Donos.Num() >= Maximo) { return false; }
        FDono Novo;
        Novo.Quem = Quem;
        Donos.Add(Novo);
        return true;
    }

    /** O dono avisa que segue agindo. Devolve false se a vez já não é dele. */
    bool Renovar(const void* Quem)
    {
        const int32 i = Achar(Quem);
        if (i != INDEX_NONE) { Donos[i].Espera.Empty(); }
        return i != INDEX_NONE;
    }

    void Soltar(const void* Quem) { Donos.RemoveAll([Quem](const FDono& D) { return D.Quem == Quem; }); }

private:
    struct FDono
    {
        const void* Quem = nullptr;
        TMap<const void*, float> Espera; // quem está na fila e há quantos segundos não vê este dono agir
    };
    int32 Achar(const void* Quem) const { return Donos.IndexOfByPredicate([Quem](const FDono& D) { return D.Quem == Quem; }); }

    int32 Maximo;
    float Validade; // s sem agir até a vez passar adiante, quando há alguém esperando
    TArray<FDono> Donos;
};
```

## O cérebro

Não move nada: recebe o que a cena vê e diz para onde ir, a que velocidade e para onde olhar. Serve também para inimigo que voa ou que anda sem navmesh.

```cpp demo/unreal/CerebroDoInimigo.h#cabecalho
#pragma once
#include "CoreMinimal.h"
#include "VezDeAtacar.h"
#include "CerebroDoInimigo.generated.h"

UENUM(BlueprintType)
enum class EEstadoDoInimigo : uint8 { Patrulha, Perseguir, Procurar, Aviso, Golpe, Descanso, Atordoado, Morto };

USTRUCT(BlueprintType)
struct FAjusteDoInimigo
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Visao = 1200.f;      // cm
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Cone = 110.f;        // graus, de ponta a ponta
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Perto = 250.f;       // cm: daqui para dentro ele percebe de qualquer lado
    UPROPERTY(EditAnywhere, Category = "Inimigo") float TempoNotar = 0.6f;   // s, e menos quando o jogador está na metade mais próxima
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Memoria = 3.f;       // s sem ver até parar de perseguir
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Procura = 4.f;       // s
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Alcance = 180.f;     // cm, entre os centros das cápsulas
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Arco = 120.f;        // graus, de ponta a ponta, em que o golpe acerta
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Aviso = 0.45f;       // s
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Golpe = 0.15f;       // s
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Descanso = 0.9f;     // s
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Andar = 150.f;       // cm/s
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Correr = 400.f;      // cm/s
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Pausa = 2.f;         // s parado em cada ponto da patrulha
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Paciencia = 30.f;    // s tentando chegar a um ponto antes de desistir dele
};

/** O que a cena conta ao cérebro em cada passo. */
struct FSentidosDoInimigo
{
    FVector Posicao = FVector::ZeroVector, Frente = FVector::ForwardVector; // do inimigo
    FVector Jogador = FVector::ZeroVector;
    bool bParede = true;     // há parede entre os olhos e o jogador
    bool bChegou = false;    // o caminho até Destino() acabou
};

/** Decide o que o inimigo faz. Não move nada: diz para onde ir, a que velocidade e para onde olhar. */
class FCerebroDoInimigo
{
public:
    /** Recomeça do zero. InRota são os pontos da patrulha, com pelo menos um, que é o posto para onde ele volta. */
    void Comecar(const FAjusteDoInimigo& InAjuste, FVezDeAtacar& InVez, const TArray<FVector>& InRota);
    void Passo(const FSentidosDoInimigo& S, float Dt);

    void Morrer() { if (E != EEstadoDoInimigo::Morto) { Mudar(EEstadoDoInimigo::Morto); } }
    /** Levou dano: conta como ver quem bateu, a qualquer distância. Não interrompe o golpe dele. */
    void Ferir(const FVector& DeOnde);
    /** Interrompe o golpe. */
    void Atordoar(float Segundos);
    /** Saiu da cena: a vez volta na hora. */
    void Sair() { if (Vez) { Vez->Soltar(this); } }

    EEstadoDoInimigo Estado() const { return E; }
    int32 Trocas() const { return NumTrocas; }      // mudou desde a última vez que você olhou? troque a animação
    bool Acertou() const { return bAcertou; }       // vale só no passo em que o golpe pega: tire a vida do jogador
    float Alerta() const { return Medidor; }        // 0 a 1: mostre com som ou ícone
    FVector Frente() const { return Olhar; }
    FVector Destino() const { return Alvo; }
    bool Atacando() const { return E == EEstadoDoInimigo::Aviso || E == EEstadoDoInimigo::Golpe || E == EEstadoDoInimigo::Descanso; }
    /** true: o corpo fica parado e vira para Frente(). false: ele olha para onde anda. */
    bool Encara() const { return bEncarando || Atacando(); }
    float Velocidade() const;

private:
    void Mudar(EEstadoDoInimigo Novo);
    void Patrulhar(bool bChegou, float Dt);
    bool Ve(const FSentidosDoInimigo& S) const;
    bool NaFrente(const FSentidosDoInimigo& S, float Graus) const;

    FAjusteDoInimigo A;
    FVezDeAtacar* Vez = nullptr;
    TArray<FVector> Rota;
    EEstadoDoInimigo E = EEstadoDoInimigo::Patrulha;
    int32 Ponto = 0, NumTrocas = 0;
    float T = 0.f, SemVer = 0.f, Tonto = 0.f, Parado = 0.f, Viagem = 0.f, Medidor = 0.f;
    bool bViuAlguem = false, bEncarando = false, bAcertou = false;
    FVector Olhar = FVector::ForwardVector, Alvo = FVector::ZeroVector; // sem valor, FVector nasce com lixo da memória, e não com zero
    FVector Ultimo = FVector::ZeroVector; // onde viu o jogador pela última vez
    FVector Posto = FVector::ZeroVector;  // para onde olhava quando nasceu
};
```

```cpp demo/unreal/CerebroDoInimigo.cpp#corpo
#include "CerebroDoInimigo.h"

void FCerebroDoInimigo::Comecar(const FAjusteDoInimigo& InAjuste, FVezDeAtacar& InVez, const TArray<FVector>& InRota)
{
    Sair();
    *this = FCerebroDoInimigo();
    A = InAjuste;
    Vez = &InVez;
    Rota = InRota;
    Alvo = Rota[0];
}

void FCerebroDoInimigo::Ferir(const FVector& DeOnde)
{
    if (E == EEstadoDoInimigo::Morto) { return; }
    Ultimo = DeOnde; SemVer = 0.f; bViuAlguem = true; Medidor = 1.f;
    if (E == EEstadoDoInimigo::Patrulha || E == EEstadoDoInimigo::Procurar) { Mudar(EEstadoDoInimigo::Perseguir); }
}

void FCerebroDoInimigo::Atordoar(float Segundos)
{
    if (E != EEstadoDoInimigo::Morto) { Tonto = Segundos; Mudar(EEstadoDoInimigo::Atordoado); }
}

void FCerebroDoInimigo::Passo(const FSentidosDoInimigo& S, float Dt)
{
    bAcertou = false;
    if (!Vez || E == EEstadoDoInimigo::Morto) { return; }
    T += Dt;
    if (!Atacando()) { Olhar = S.Frente.GetSafeNormal2D(); } // do aviso ao fim do descanso, a direção fica travada
    if (Posto.IsZero()) { Posto = Olhar; }
    const bool bVe = Ve(S);
    if (!Vez->Renovar(this) && (E == EEstadoDoInimigo::Aviso || E == EEstadoDoInimigo::Golpe)) { Mudar(EEstadoDoInimigo::Perseguir); } // ficou parado e a vez foi para outro: volta para a fila
    const double D = FVector::Dist(S.Jogador, S.Posicao);
    // Notar leva tempo, e menos quando está perto: dá ao jogador a chance de recuar.
    Medidor = FMath::Clamp(Medidor + (bVe ? Dt / A.TempoNotar * (D < A.Visao / 2.f ? 1.6f : 1.f) : -Dt / 2.f), 0.f, 1.f);
    if (bVe) { Ultimo = S.Jogador; SemVer = 0.f; bViuAlguem = true; } else { SemVer += Dt; }
    bEncarando = false;

    switch (E)
    {
    case EEstadoDoInimigo::Patrulha:
        if (Medidor >= 1.f) { Mudar(EEstadoDoInimigo::Perseguir); } else { Patrulhar(S.bChegou, Dt); }
        break;
    case EEstadoDoInimigo::Perseguir:
        if (SemVer > A.Memoria) { Mudar(EEstadoDoInimigo::Procurar); break; }
        Alvo = Ultimo; // onde viu por último, e não onde o jogador está: é o que permite despistar
        if (D > A.Alcance || !bVe) { break; }
        bEncarando = true;
        if (const FVector Rumo = (S.Jogador - S.Posicao).GetSafeNormal2D(); !Rumo.IsZero()) { Olhar = Rumo; } // vira antes do aviso; daqui até o fim do golpe a direção não muda
        if (Vez->Pedir(this, Dt)) { Mudar(EEstadoDoInimigo::Aviso); }
        break;
    case EEstadoDoInimigo::Procurar:
        Alvo = Ultimo; // de novo: depois de um atordoamento longo, ele chega aqui sem ter perseguido
        if (Medidor >= 1.f && bVe) { Mudar(EEstadoDoInimigo::Perseguir); }
        else if (T > A.Procura && (S.bChegou || T > A.Paciencia)) { Mudar(EEstadoDoInimigo::Patrulha); }
        break;
    case EEstadoDoInimigo::Aviso: // animação de preparo: o jogador lê e reage
        if (T >= A.Aviso) { Mudar(EEstadoDoInimigo::Golpe); }
        break;
    case EEstadoDoInimigo::Golpe:
        if (T < A.Golpe) { break; }
        bAcertou = !S.bParede && D <= A.Alcance * 1.1f && NaFrente(S, A.Arco); // distância não basta: rolar para as costas salva
        Mudar(EEstadoDoInimigo::Descanso);
        break;
    case EEstadoDoInimigo::Descanso: // janela para o jogador revidar
        if (T >= A.Descanso) { Mudar(EEstadoDoInimigo::Perseguir); }
        break;
    case EEstadoDoInimigo::Atordoado:
        if (T >= Tonto) { Mudar(bViuAlguem ? EEstadoDoInimigo::Perseguir : EEstadoDoInimigo::Patrulha); }
        break;
    case EEstadoDoInimigo::Morto:
        break;
    }
}

void FCerebroDoInimigo::Patrulhar(bool bChegou, float Dt)
{
    Alvo = Rota[Ponto];
    (bChegou ? Parado : Viagem) += Dt;
    if (bChegou && Rota.Num() == 1 && Parado > 0.3f) { bEncarando = true; Olhar = Posto; return; } // guarda: de volta ao posto, vigia o mesmo lado de antes
    if (Parado < A.Pausa && Viagem < A.Paciencia) { return; }
    Parado = Viagem = 0.f;
    Ponto = (Ponto + 1) % Rota.Num();
    Alvo = Rota[Ponto];
}

/** Toda troca de estado passa por aqui: sair do ataque, por qualquer motivo, devolve a vez. */
void FCerebroDoInimigo::Mudar(EEstadoDoInimigo Novo)
{
    E = Novo;
    NumTrocas++;
    T = Parado = Viagem = 0.f;
    if (!Atacando()) { Sair(); }
}

float FCerebroDoInimigo::Velocidade() const
{
    if (Encara()) { return 0.f; }
    if (E == EEstadoDoInimigo::Perseguir) { return A.Correr; }
    return E == EEstadoDoInimigo::Patrulha || E == EEstadoDoInimigo::Procurar ? A.Andar : 0.f;
}

bool FCerebroDoInimigo::Ve(const FSentidosDoInimigo& S) const
{
    const double D = FVector::Dist(S.Jogador, S.Posicao);
    return !S.bParede && D <= A.Visao && (D < A.Perto || NaFrente(S, A.Cone));
}

bool FCerebroDoInimigo::NaFrente(const FSentidosDoInimigo& S, float Graus) const
{
    const FVector Rumo = (S.Jogador - S.Posicao).GetSafeNormal2D();
    return Rumo.IsZero() || FVector::DotProduct(Olhar, Rumo) >= FMath::Cos(FMath::DegreesToRadians(Graus / 2.f));
}
```

## O grupo

Quem tem o mesmo `Grupo` divide a vez. O valor de fábrica é igual para todos: o limite já vale para quem ninguém preencheu e para os criados durante o jogo. Dê nomes diferentes a grupos que lutam em lugares diferentes.

```cpp demo/unreal/GruposDeInimigos.h#grupos
#pragma once
#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "VezDeAtacar.h"
#include "GruposDeInimigos.generated.h"

/** Uma vez de atacar para cada grupo da fase. A engine cria este objeto sozinha, um por mundo. */
UCLASS()
class UGruposDeInimigos : public UWorldSubsystem
{
    GENERATED_BODY()
public:
    /** Quem cria o grupo é o primeiro inimigo dele, e o máximo é o desse inimigo. */
    FVezDeAtacar& Vez(FName Grupo, int32 Maximo)
    {
        TUniquePtr<FVezDeAtacar>& Guardada = Vezes.FindOrAdd(Grupo);
        if (!Guardada) { Guardada = MakeUnique<FVezDeAtacar>(Maximo); } // fora do mapa: o endereço não muda quando ele cresce
        return *Guardada;
    }

private:
    TMap<FName, TUniquePtr<FVezDeAtacar>> Vezes;
};
```

## O corpo

```cpp demo/unreal/InimigoPatrulheiro.h#cabecalho
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "CerebroDoInimigo.h"
#include "InimigoPatrulheiro.generated.h"

/** O corpo do inimigo: ajustes, vida e o que a animação precisa saber. Quem decide é o ControladorDoInimigo. */
UCLASS()
class AInimigoPatrulheiro : public ACharacter
{
    GENERATED_BODY()
public:
    AInimigoPatrulheiro();
    virtual float TakeDamage(float Quanto, FDamageEvent const& Evento, AController* Autor, AActor* Causador) override;
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
    void Mostrar(EEstadoDoInimigo Novo);

    UPROPERTY(EditAnywhere, Category = "Inimigo") FAjusteDoInimigo Ajuste;
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Vida = 100.f;
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Dano = 10.f;
    UPROPERTY(EditAnywhere, Category = "Inimigo") FName Grupo = TEXT("Todos"); // quem tem o mesmo nome divide a vez de atacar
    UPROPERTY(EditAnywhere, Category = "Inimigo") int32 AtacamJuntos = 2;
    UPROPERTY(EditAnywhere, Category = "Inimigo") bool bDesenhar = false;      // cone, arco e linha de visão, com o jogo rodando
    /** Target Points da fase. Vazio: fica de guarda onde nasceu, e volta para lá. */
    UPROPERTY(EditInstanceOnly, Category = "Inimigo") TArray<TObjectPtr<AActor>> Patrulha;

    /** Para o Animation Blueprint. */
    UPROPERTY(BlueprintReadOnly, ReplicatedUsing = OnRep_Estado, Category = "Inimigo") EEstadoDoInimigo Estado = EEstadoDoInimigo::Patrulha;

protected:
    /** Montage, som e luz do aviso, em Blueprint. */
    UFUNCTION(BlueprintImplementableEvent, Category = "Inimigo") void AoMudarEstado(EEstadoDoInimigo Novo);

private:
    UFUNCTION() void OnRep_Estado();
};
```

```cpp demo/unreal/InimigoPatrulheiro.cpp#corpo
#include "InimigoPatrulheiro.h"
#include "Components/CapsuleComponent.h"
#include "ControladorDoInimigo.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Net/UnrealNetwork.h"

AInimigoPatrulheiro::AInimigoPatrulheiro()
{
    AIControllerClass = AControladorDoInimigo::StaticClass();
    AutoPossessAI = EAutoPossessAI::PlacedInWorldOrSpawned; // de fábrica, só quem já está na fase ganha controlador
    bUseControllerRotationYaw = false;
    GetCharacterMovement()->bOrientRotationToMovement = true;
    GetCharacterMovement()->RotationRate = FRotator(0., 720., 0.); // graus/s
}

float AInimigoPatrulheiro::TakeDamage(float Quanto, FDamageEvent const& Evento, AController* Autor, AActor* Causador)
{
    const float Levou = Super::TakeDamage(Quanto, Evento, Autor, Causador);
    if (Levou <= 0.f || Vida <= 0.f) { return Levou; }
    Vida -= Levou;
    AControladorDoInimigo* Mente = Cast<AControladorDoInimigo>(GetController());
    const APawn* Atirador = Autor ? Autor->GetPawn() : nullptr; // quem atirou, e não a bala
    if (Vida > 0.f)
    {
        if (Mente && (Atirador || Causador)) { Mente->Ferir(Atirador ? Atirador->GetNavAgentLocation() : Causador->GetActorLocation()); }
        return Levou;
    }
    if (Mente) { Mente->Morrer(); }
    GetCharacterMovement()->SetMovementMode(MOVE_None);                         // sem isto, o corpo sem colisão cai pelo chão
    GetCapsuleComponent()->SetCollisionEnabled(ECollisionEnabled::NoCollision); // o morto não empurra nem bloqueia os outros
    SetLifeSpan(10.f);
    return Levou;
}

void AInimigoPatrulheiro::Mostrar(EEstadoDoInimigo Novo) { Estado = Novo; OnRep_Estado(); } // a engine só chama OnRep nos clientes
void AInimigoPatrulheiro::OnRep_Estado() { AoMudarEstado(Estado); }

void AInimigoPatrulheiro::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(AInimigoPatrulheiro, Estado);
}
```

## O controlador

```cpp demo/unreal/ControladorDoInimigo.h#cabecalho
#pragma once
#include "CoreMinimal.h"
#include "AIController.h"
#include "CerebroDoInimigo.h"
#include "ControladorDoInimigo.generated.h"

class AInimigoPatrulheiro;

/** Liga o cérebro à engine: raio de visão, caminho, giro e golpe. Em rede, só existe no servidor. */
UCLASS()
class AControladorDoInimigo : public AAIController
{
    GENERATED_BODY()
public:
    AControladorDoInimigo() { PrimaryActorTick.bCanEverTick = true; }
    virtual void Tick(float Dt) override;
    void Ferir(const FVector& DeOnde) { Cerebro.Ferir(DeOnde); }
    void Atordoar(float Segundos) { Cerebro.Atordoar(Segundos); }
    void Morrer();
    float Alerta() const { return Cerebro.Alerta(); } // 0 a 1, para o ícone em cima da cabeça

protected:
    virtual void OnPossess(APawn* Corpo) override;
    virtual void OnUnPossess() override;
    /** Quem ele caça, ou nulo se não há ninguém vivo. Com vários jogadores, devolva o mais próximo. */
    virtual APawn* EscolherAlvo() const;

private:
    void Mover(float Dt);
    void Mostrar();
    void Desenhar(const APawn* Alvo) const;

    UPROPERTY() TObjectPtr<AInimigoPatrulheiro> Inimigo;
    FCerebroDoInimigo Cerebro;
    FVector Pedido = FVector::ZeroVector;
    float ProximaVista = 0.f, ProximoPedido = 0.f; // s que faltam
    int32 TrocasVistas = 0;
    bool bPediu = false, bParede = true, bAvisou = false;
};
```

```cpp demo/unreal/ControladorDoInimigo.cpp#corpo
#include "ControladorDoInimigo.h"
#include "DrawDebugHelpers.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/DamageType.h"
#include "GruposDeInimigos.h"
#include "InimigoPatrulheiro.h"
#include "Kismet/GameplayStatics.h"

void AControladorDoInimigo::OnPossess(APawn* Corpo)
{
    Super::OnPossess(Corpo);
    Inimigo = Cast<AInimigoPatrulheiro>(Corpo);
    if (!Inimigo) { return; }
    TArray<FVector> Rota;
    for (const TObjectPtr<AActor>& Ponto : Inimigo->Patrulha) { if (Ponto) { Rota.Add(Ponto->GetActorLocation()); } }
    if (Rota.IsEmpty()) { Rota.Add(Inimigo->GetNavAgentLocation()); }
    Cerebro.Comecar(Inimigo->Ajuste, GetWorld()->GetSubsystem<UGruposDeInimigos>()->Vez(Inimigo->Grupo, Inimigo->AtacamJuntos), Rota);
    ProximaVista = static_cast<float>(GetUniqueID() % 10) * 0.01f; // espalha os raios do grupo por quadros diferentes
    TrocasVistas = 0;
    bPediu = false;
    bParede = true; // até o primeiro raio, ele não vê nada
}

void AControladorDoInimigo::OnUnPossess()
{
    Cerebro.Sair(); // foi destruído ou trocou de dono: a vez volta na hora
    Inimigo = nullptr;
    Super::OnUnPossess();
}

APawn* AControladorDoInimigo::EscolherAlvo() const { return UGameplayStatics::GetPlayerPawn(this, 0); }

void AControladorDoInimigo::Tick(float Dt)
{
    Super::Tick(Dt);
    if (!Inimigo || Cerebro.Estado() == EEstadoDoInimigo::Morto) { return; }
    APawn* Alvo = EscolherAlvo();
    ProximaVista -= Dt;
    if (ProximaVista <= 0.f) { ProximaVista = 0.1f; bParede = !Alvo || !LineOfSightTo(Alvo); } // 10 vezes por segundo; o resto roda todo quadro

    FSentidosDoInimigo S;
    // Os pés dos dois, e não o centro: quando o jogador pula, o centro dele fica longe demais do navmesh, e o MoveTo falha.
    S.Posicao = Inimigo->GetNavAgentLocation();
    S.Frente = Inimigo->GetActorForwardVector();
    S.Jogador = Alvo ? Alvo->GetNavAgentLocation() : S.Posicao;
    S.bParede = bParede || !Alvo;
    S.bChegou = bPediu && Pedido == Cerebro.Destino() && GetMoveStatus() == EPathFollowingStatus::Idle;
    Cerebro.Passo(S, Dt);
    Mostrar();
    if (Cerebro.Acertou() && Alvo) { UGameplayStatics::ApplyDamage(Alvo, Inimigo->Dano, this, Inimigo, UDamageType::StaticClass()); }
    if (!Inimigo || Cerebro.Estado() == EEstadoDoInimigo::Morto) { return; } // o próprio golpe pode matá-lo, com dano de volta
    Mover(Dt);
    if (Inimigo->bDesenhar) { Desenhar(Alvo); }
}

void AControladorDoInimigo::Mover(float Dt)
{
    ProximoPedido -= Dt;
    const bool bParado = GetMoveStatus() == EPathFollowingStatus::Idle;
    if (Cerebro.Velocidade() <= 0.f)
    {
        if (!bParado) { StopMovement(); bPediu = false; } // para na hora: sem isto ele desliza durante o aviso
        if (Cerebro.Encara())
        {
            const double Giro = Inimigo->GetActorRotation().Yaw, Falta = FMath::FindDeltaAngleDegrees(Giro, Cerebro.Frente().Rotation().Yaw);
            Inimigo->SetActorRotation(FRotator(0., Giro + FMath::Clamp(Falta, -720. * Dt, 720. * Dt), 0.)); // meia-volta em 0,25 s, antes do fim do aviso
        }
        return;
    }
    Inimigo->GetCharacterMovement()->MaxWalkSpeed = Cerebro.Velocidade();
    const bool bInsiste = bParado && Cerebro.Estado() == EEstadoDoInimigo::Perseguir; // esbarrou em outro inimigo e a engine desistiu do caminho
    if (ProximoPedido > 0.f || (bPediu && Pedido == Cerebro.Destino() && !bInsiste)) { return; }
    ProximoPedido = 0.2f; // no máximo 5 caminhos por segundo, mesmo com o jogador correndo
    Pedido = Cerebro.Destino();
    bPediu = true;
    FAIMoveRequest Ordem(Pedido);
    Ordem.SetAcceptanceRadius(20.f).SetReachTestIncludesAgentRadius(false);
    if (MoveTo(Ordem).Code == EPathFollowingRequestResult::Failed && !bAvisou)
    {
        bAvisou = true;
        UE_LOG(LogTemp, Warning, TEXT("%s: sem caminho. Falta Nav Mesh Bounds Volume, o ponto está fora do verde (tecla P), ou o alvo está no ar"), *Inimigo->GetName());
    }
}

void AControladorDoInimigo::Morrer()
{
    Cerebro.Morrer();
    StopMovement();
    Mostrar();
}

void AControladorDoInimigo::Mostrar()
{
    if (Cerebro.Trocas() == TrocasVistas || !Inimigo) { return; }
    TrocasVistas = Cerebro.Trocas();
    Inimigo->Mostrar(Cerebro.Estado());
}

void AControladorDoInimigo::Desenhar(const APawn* Alvo) const
{
#if ENABLE_DRAW_DEBUG
    const FVector Aqui = Inimigo->GetActorLocation();
    const FAjusteDoInimigo& A = Inimigo->Ajuste;
    const auto Leque = [&](float Raio, float Graus, const FColor& Cor)
    {
        FVector Antes = Aqui;
        for (int32 i = 0; i <= 12; i++)
        {
            const FRotator Lado(0., Inimigo->GetActorRotation().Yaw + Graus * (i / 12.f - 0.5f), 0.);
            const FVector Ponta = Aqui + Lado.Vector() * Raio;
            DrawDebugLine(GetWorld(), Antes, Ponta, Cor);
            Antes = Ponta;
        }
        DrawDebugLine(GetWorld(), Antes, Aqui, Cor);
    };
    Leque(A.Visao, A.Cone, FColor::Yellow);
    Leque(A.Alcance, A.Arco, FColor::Red);
    if (Alvo) { DrawDebugLine(GetWorld(), Aqui, Alvo->GetActorLocation(), bParede ? FColor::Black : FColor::Green); }
#endif
}
```

Um golpe forte chama `Atordoar(segundos)` no controlador, depois do dano.

## No editor

1. **Navmesh:** arraste um *Nav Mesh Bounds Volume* e aumente até cobrir o chão. A tecla `P` pinta de verde onde ele anda.
2. **Inimigo:** crie um Blueprint filho de `InimigoPatrulheiro` e ponha a malha e o *Animation Blueprint*. *AI Controller Class* e *Auto Possess AI* já vêm certos do C++: não troque.
3. **Patrulha:** ponha *Target Points* no chão da fase, selecione o inimigo na fase e adicione os pontos em *Patrulha*. Ele para 2 s em cada um. Sem nenhum, guarda o lugar onde nasceu.
4. **Dano no jogador:** o golpe chama `ApplyDamage`. No personagem do jogador, trate *Event AnyDamage* em Blueprint ou `TakeDamage` em C++. Se o corpo do jogador continua na fase depois de morto, faça `EscolherAlvo()` devolver nulo: ele procura, desiste e volta ao posto.
5. **Dano no inimigo:** use *Apply Damage* com *Event Instigator* preenchido com o controlador de quem atirou. É por ele que o inimigo sabe de onde veio o tiro. Sem ele, vale o lugar da bala.
6. **Aviso:** no Blueprint do inimigo, implemente *Ao Mudar Estado*, com um *Switch on EEstadoDoInimigo*. Em *Aviso*, toque a montage de preparo e o som. É o passo que o jogador lê: não pule.
7. **Animation Blueprint:** leia `Estado` do dono para trocar de pose e a velocidade para misturar parado, andar e correr. Ajuste a velocidade das montages para 0,45 s, 0,15 s e 0,9 s, com *Root Motion* desligado: quem decide o tempo é o cérebro.

Criado durante o jogo, `SpawnActor` basta. Para dar a ele uma patrulha, use `SpawnActorDeferred`, preencha `Patrulha` e chame `FinishSpawning`: o controlador lê a lista quando assume o corpo.

## Quantos inimigos

- O raio de visão roda 10 vezes por segundo, em quadros diferentes para cada um. O resto roda todo quadro e é conta simples.
- Cada um pede no máximo 5 caminhos por segundo, e só quando o destino muda.
- **Eles se empurram na porta?** Troque a classe mãe do controlador por `ADetourCrowdAIController`, de `DetourCrowdAIController.h`. O resto do código fica igual. Os limites estão em `recast-navigation`.

## Quando trocar por outra ferramenta

| Situação | Use |
|---|---|
| Até uns 8 estados, como aqui | este código: cabe em teste sem abrir o editor |
| Um designer monta o comportamento, ou há muitos inimigos com partes em comum | State Tree ou Behavior Tree, em `unreal-ai` |
| Vários sentidos, equipes, barulho | *AI Perception*, em `unreal-ai` |

Em qualquer uma, mantenha `FVezDeAtacar` e o aviso de 0,45 s em código, e chame de uma tarefa. A vez é do grupo: um lugar só manda nela.

## Conferir no editor

- Ligue *Desenhar* no inimigo. O amarelo abre 110° e vai a 12 m, o vermelho abre 120° e vai a 1,8 m. A linha até o jogador é verde com a visão livre e preta com parede.
- Fique a 10 m, na frente dele: ele parte em 0,6 s. Volte atrás de uma parede: ele corre até onde viu você, espera, procura por 4 s, volta ao posto andando e olha de novo para o lado que vigiava.
- De costas, a 8 m, cause um dano nele: ele corre até o lugar do tiro.
- No aviso, passe para as costas dele: não leva o golpe, e ele não gira para acompanhar.
- Ponha 6 na fase: nunca mais de 2 em *Aviso* ou *Golpe*. Mate os que estão no aviso, um atrás do outro: o último ainda ataca.
- Tecla `'` (apóstrofo) com o jogo rodando abre o Gameplay Debugger. O `0` do teclado numérico mostra o navmesh, e o `1`, o controlador e o caminho.

## Só na Unreal

- **Colocado na fase ele anda; criado durante o jogo, fica parado.** *Auto Possess AI* vem em *Placed in World*. O construtor usa *Placed in World or Spawned*. Confira se o Blueprint filho não guardou o valor antigo.
- **Persegue através da parede.** `MoveToActor` atualiza o destino sozinho com a posição real do jogador. Aqui é `MoveTo` para o último lugar visto.
- **Não enxerga ninguém.** `LineOfSightTo` usa o canal *Visibility*. Um volume invisível que bloqueia *Visibility* conta como parede.
- **"sem caminho" no Output Log.** O ponto está fora do verde, falta o volume, ou o alvo está no ar. O destino são os pés do jogador, que no pulo de 2,2 m ainda acham o navmesh embaixo; em uma queda longa, ele para e volta a perseguir no pouso. A lista completa de causas está em `unreal-ai`.
- **A distância do golpe é entre os centros das cápsulas.** Inimigo gigante precisa de `Alcance` maior: some os dois raios e a arma.
- **Em rede,** a documentação avisa que o `AIController` só existe no servidor. Por isso `Estado` fica no personagem e é replicado, e `AoMudarEstado` roda em todas as máquinas. Faça `EscolherAlvo()` devolver o jogador vivo mais próximo, percorrendo `GetWorld()->GetPlayerControllerIterator()`.

Fontes, abertas em 30/12/2026: [AAIController](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/AIModule/AAIController) (servidor, `MoveToActor` e `LineOfSightTo`), [EAutoPossessAI](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/EAutoPossessAI), [navegação básica](https://dev.epicgames.com/documentation/en-us/unreal-engine/basic-navigation-in-unreal-engine) e [depuração de IA](https://dev.epicgames.com/documentation/en-us/unreal-engine/ai-debugging-in-unreal-engine). O canal da visão e a cápsula são prática da área.
