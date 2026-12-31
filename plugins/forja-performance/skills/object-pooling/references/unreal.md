# Object pooling na Unreal

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9, com o Niagara, que já vem ligado.

## Primeiro, precisa de piscina?

| O que nasce e morre | Use |
|---|---|
| faísca, fumaça, impacto, cápsula de bala | Niagara, com *Pooling Method*. Nenhuma linha de piscina sua |
| bala que chega no mesmo quadro (pistola, rifle) | `LineTraceSingleByChannel` e um efeito Niagara. Não existe projétil |
| marca de tiro | *Spawn Decal at Location*, com *Life Span* preenchido |
| flecha, foguete, bala lenta, às dezenas por segundo | a piscina de atores abaixo |
| inimigo, item, porta: poucos por segundo | `SpawnActor` e `Destroy`, medidos antes |
| milhares de balas ao mesmo tempo | nem ator, nem piscina: posições em uma lista e um *Instanced Static Mesh* ou Niagara para desenhar |

Criar um ator monta os componentes, registra a física e chama o *Construction Script*. Destruir deixa o objeto para o coletor de lixo, que para o jogo enquanto procura quem ainda está em uso. A própria documentação lista a piscina entre os jeitos de evitar esse engasgo, e avisa que ela complica o código.

## Efeito com Niagara

Em Blueprint, escolha *Auto Release* em *Pooling Method*, no nó *Spawn System at Location*. Em C++, é o parâmetro `ENCPoolMethod::AutoRelease`, como em `AoBater`, mais abaixo. O efeito volta sozinho quando termina, então o sistema não pode estar em laço.

- **Tamanho:** no asset do sistema, em *System Properties → Performance*, ficam o máximo guardado e quantos nascem prontos no carregamento.
- **Efeito preso a algo que você desliga na mão,** como fogo de motor: `ManualRelease`, e chame `ReleaseToPool()` ao terminar. Quem esquece perde um componente por uso.
- **Nunca guarde o ponteiro** de um efeito em `AutoRelease`: ele já pode ser a explosão de outro lugar.

## Emprestimos.h, as regras

Trabalha com o número da vaga, sem conhecer ator nenhum. Foi testado a 30, 60 e 120 quadros por segundo em [demo/unreal/EmprestimosTestes.cpp](../demo/unreal/EmprestimosTestes.cpp).

```cpp demo/unreal/Emprestimos.h#emprestimos
#pragma once
#include "CoreMinimal.h"
#include "Emprestimos.generated.h"

UENUM(BlueprintType)
enum class EFaltaNaPiscina : uint8 { Crescer, Recusar, ReciclarMaisAntigo };

/** Regras da piscina, por número de vaga: quem está em uso, o que fazer quando acaba e quanto foi usado de verdade. */
class FEmprestimos
{
public:
    void Comecar(int32 InTamanho, EFaltaNaPiscina InQuandoFalta)
    {
        *this = FEmprestimos();
        Tamanho = InTamanho;
        QuandoFalta = InQuandoFalta;
        Vagas.SetNum(Tamanho);
        for (int32 i = Tamanho - 1; i >= 0; i--) { Livres.Add(i); }
    }

    /** Vivos ao mesmo tempo = nascimentos por segundo × vida, mais 20% de folga. */
    static int32 TamanhoPara(float NascemPorSegundo, float VidaEmSegundos) { return ComFolga(FMath::CeilToInt(NascemPorSegundo * VidaEmSegundos)); }
    /** Para acertar o campo depois de jogar com Crescer. Nas outras duas políticas o pico não passa do tamanho: olhe as faltas. */
    int32 TamanhoSugerido() const { return ComFolga(Pico); }

    /** INDEX_NONE quando a política é Recusar e acabou. Em ReciclarMaisAntigo, o objeto da vaga ainda está em jogo: quem reusa zera tudo. */
    int32 Pegar()
    {
        if (NumEmUso >= Tamanho)
        {
            Faltas++;
            if (QuandoFalta == EFaltaNaPiscina::Recusar) { return INDEX_NONE; }
            if (QuandoFalta == EFaltaNaPiscina::ReciclarMaisAntigo) { Devolver(MaisAntiga()); } // com todas presas, cresce
        }
        const int32 i = Livres.IsEmpty() ? Vagas.Add(FVaga()) : Livres.Pop();
        Vagas[i].bEmUso = true;
        Vagas[i].Vez = ++Saidas;
        Pico = FMath::Max(Pico, ++NumEmUso);
        return i;
    }

    /** Presa até a devolução: não é reciclada. É para quem está no meio da própria batida, porque o dano pode pedir outro objeto desta piscina. */
    void Prender(int32 i) { if (Vagas.IsValidIndex(i)) { Vagas[i].bPresa = true; } }

    /** Só devolve se estava em uso: a bala que toca dois alvos no mesmo passo devolve duas vezes. */
    bool Devolver(int32 i)
    {
        if (!Vagas.IsValidIndex(i) || !Vagas[i].bEmUso) { return false; }
        Vagas[i].bEmUso = Vagas[i].bPresa = false;
        Livres.Add(i);
        NumEmUso--;
        return true;
    }

    /** Número deste empréstimo. Quem guarda referência a um objeto da piscina guarda este número junto. */
    int32 Vez(int32 i) const { return Vagas[i].Vez; }
    /** Falso se o objeto voltou para a piscina, mesmo que já tenha saído outra vez como outro inimigo. */
    bool Vale(int32 i, int32 QualVez) const { return Vagas.IsValidIndex(i) && Vagas[i].bEmUso && Vagas[i].Vez == QualVez; }

    int32 Criadas() const { return Vagas.Num(); }
    int32 EmUso() const { return NumEmUso; }
    int32 PicoDeUso() const { return Pico; }
    int32 NumFaltas() const { return Faltas; }

private:
    struct FVaga { bool bEmUso = false, bPresa = false; int32 Vez = 0; };

    static int32 ComFolga(int32 Vivos) { return Vivos + (Vivos + 4) / 5; }
    int32 MaisAntiga() const // percorre todas, e só quando falta: com 360 vagas, não aparece no Profiler
    {
        int32 Melhor = INDEX_NONE;
        for (int32 i = 0; i < Vagas.Num(); i++) { if (Vagas[i].bEmUso && !Vagas[i].bPresa && (Melhor == INDEX_NONE || Vagas[i].Vez < Vagas[Melhor].Vez)) { Melhor = i; } }
        return Melhor;
    }

    TArray<FVaga> Vagas;
    TArray<int32> Livres; // pilha: a última que voltou é a primeira a sair
    EFaltaNaPiscina QuandoFalta = EFaltaNaPiscina::Crescer;
    int32 Tamanho = 0, NumEmUso = 0, Saidas = 0, Pico = 0, Faltas = 0;
};
```

## O projétil

O estado inteiro cabe em `FVooDoProjetil`. Tudo liga e desliga em uma função só, `OnRep_Voo`, que roda no jogo de um jogador, no servidor e nos clientes.

```cpp demo/unreal/ProjetilDePiscina.h#cabecalho
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "ProjetilDePiscina.generated.h"

class APiscinaDeProjeteis;
class UNiagaraSystem;
class UProjectileMovementComponent;
class USphereComponent;

/** Tudo o que faz um projétil estar no ar ou guardado. Em rede, é só isto que viaja. */
USTRUCT()
struct FVooDoProjetil
{
    GENERATED_BODY()
    UPROPERTY() FVector Onde = FVector::ZeroVector;
    UPROPERTY() FRotator Giro = FRotator::ZeroRotator;
    UPROPERTY() int32 Vez = 0; // muda a cada tiro: dois tiros iguais em seguida ainda avisam o cliente
    UPROPERTY() bool bNoAr = false;
};

/** Projétil que volta para a piscina em vez de ser destruído. */
UCLASS()
class AProjetilDePiscina : public AActor
{
    GENERATED_BODY()
public:
    AProjetilDePiscina();
    virtual void Tick(float Dt) override;
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

    /** No lugar de Destroy. */
    UFUNCTION(BlueprintCallable, Category = "Piscina") void Devolver();

    void Preparar(APiscinaDeProjeteis* InDona, int32 InVaga) { Dona = InDona; MinhaVaga = InVaga; }
    void Acordar(const FVector& Onde, const FRotator& Giro, APawn* QuemAtirou);
    void Guardar();
    int32 Vaga() const { return MinhaVaga; }

protected:
    virtual void BeginPlay() override;
    virtual void EndPlay(const EEndPlayReason::Type Motivo) override;
    /** A cada tiro, com o projétil já no lugar. Zere aqui o que o Blueprint guarda: cor, alvo, trilha, som. */
    UFUNCTION(BlueprintImplementableEvent, Category = "Piscina") void AoNascer();
    UFUNCTION(BlueprintImplementableEvent, Category = "Piscina") void AoGuardar();

    UPROPERTY(VisibleAnywhere, Category = "Projetil") TObjectPtr<USphereComponent> Esfera;
    UPROPERTY(VisibleAnywhere, Category = "Projetil") TObjectPtr<UProjectileMovementComponent> Movimento;
    UPROPERTY(EditDefaultsOnly, Category = "Projetil") float Velocidade = 2000.f; // cm/s
    UPROPERTY(EditDefaultsOnly, Category = "Projetil") float Vida = 0.5f;         // s
    UPROPERTY(EditDefaultsOnly, Category = "Projetil") float Dano = 10.f;
    UPROPERTY(EditDefaultsOnly, Category = "Projetil") TObjectPtr<UNiagaraSystem> Impacto;

private:
    UFUNCTION() void AoBater(UPrimitiveComponent* Meu, AActor* Outro, UPrimitiveComponent* CorpoDoOutro, FVector Impulso, const FHitResult& Batida);
    UFUNCTION() void OnRep_Voo();

    UPROPERTY(ReplicatedUsing = OnRep_Voo) FVooDoProjetil Voo; // só viaja com Replicates no Blueprint ligado
    TWeakObjectPtr<APiscinaDeProjeteis> Dona;
    int32 MinhaVaga = INDEX_NONE;
    float Resta = 0.f;
};
```

```cpp demo/unreal/ProjetilDePiscina.cpp#corpo
#include "ProjetilDePiscina.h"
#include "Components/SphereComponent.h"
#include "GameFramework/DamageType.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/ProjectileMovementComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Net/UnrealNetwork.h"
#include "NiagaraFunctionLibrary.h"
#include "NiagaraSystem.h"
#include "PiscinaDeProjeteis.h"

AProjetilDePiscina::AProjetilDePiscina()
{
    PrimaryActorTick.bCanEverTick = true;
    Esfera = CreateDefaultSubobject<USphereComponent>(TEXT("Esfera"));
    Esfera->InitSphereRadius(5.f);
    Esfera->SetCollisionProfileName(TEXT("BlockAllDynamic")); // troque no Blueprint pelo perfil Projetil
    RootComponent = Esfera;
    Movimento = CreateDefaultSubobject<UProjectileMovementComponent>(TEXT("Movimento"));
    Movimento->ProjectileGravityScale = 0.f;
    Movimento->bRotationFollowsVelocity = true;
}

void AProjetilDePiscina::BeginPlay()
{
    Super::BeginPlay();
    Esfera->OnComponentHit.AddDynamic(this, &AProjetilDePiscina::AoBater); // uma vez só: em Acordar, o dano dobraria a cada reuso
    OnRep_Voo(); // nasce guardado, também no cliente
}

void AProjetilDePiscina::Acordar(const FVector& Onde, const FRotator& Giro, APawn* QuemAtirou)
{
    SetInstigator(QuemAtirou);
    Voo.Onde = Onde;
    Voo.Giro = Giro;
    Voo.Vez++;
    Voo.bNoAr = true;
    OnRep_Voo(); // a engine só chama sozinha nos clientes
    ForceNetUpdate();
}

void AProjetilDePiscina::Guardar()
{
    Voo.bNoAr = false;
    OnRep_Voo();
    ForceNetUpdate();
}

/** Liga ou desliga tudo de uma vez: desenho, colisão, Tick do ator e Tick do movimento. */
void AProjetilDePiscina::OnRep_Voo()
{
    SetActorHiddenInGame(!Voo.bNoAr);
    SetActorEnableCollision(false); // desligada durante o salto de um lugar para o outro
    SetActorTickEnabled(Voo.bNoAr);
    if (!Voo.bNoAr)
    {
        Movimento->StopMovementImmediately();
        Movimento->SetComponentTickEnabled(false);
        AoGuardar();
        return;
    }
    Esfera->ClearMoveIgnoreActors(); // senão ele atravessa para sempre quem atirou na vida passada
    if (APawn* Dono = GetInstigator()) { Esfera->IgnoreActorWhenMoving(Dono, true); }
    SetActorLocationAndRotation(Voo.Onde, Voo.Giro, false, nullptr, ETeleportType::ResetPhysics);
    Movimento->SetUpdatedComponent(Esfera); // ao bater, a engine solta a esfera do movimento: sem isto, o segundo tiro fica parado no ar
    Movimento->Velocity = Voo.Giro.Vector() * Velocidade; // InitialSpeed só vale na primeira vida
    Movimento->SetComponentTickEnabled(true);
    SetActorEnableCollision(true);
    Resta = Vida;
    AoNascer();
}

void AProjetilDePiscina::Tick(float Dt)
{
    Super::Tick(Dt);
    Resta -= Dt; // e não SetLifeSpan, que destrói o ator, nem um timer na arma, que devolveria a vida seguinte
    if (Resta <= 0.f && HasAuthority()) { Devolver(); }
}

void AProjetilDePiscina::AoBater(UPrimitiveComponent* Meu, AActor* Outro, UPrimitiveComponent* CorpoDoOutro, FVector Impulso, const FHitResult& Batida)
{
    if (!Voo.bNoAr) { return; } // dois alvos no mesmo passo
    if (Impacto) { UNiagaraFunctionLibrary::SpawnSystemAtLocation(this, Impacto, Batida.ImpactPoint, Batida.ImpactNormal.Rotation(), FVector(1.), true, true, ENCPoolMethod::AutoRelease); }
    if (!HasAuthority()) { SetActorHiddenInGame(true); return; } // no cliente, some na hora; o dano é do servidor
    if (Dona.IsValid()) { Dona->Prender(this); } // o dano pode disparar um revide: com a piscina cheia, ele levaria este mesmo projétil
    if (Outro && Dano > 0.f) { UGameplayStatics::ApplyDamage(Outro, Dano, GetInstigatorController(), this, UDamageType::StaticClass()); }
    Devolver();
}

void AProjetilDePiscina::Devolver()
{
    if (Dona.IsValid()) { Dona->Devolver(this); } else { Destroy(); } // sem piscina, o projétil ainda serve
}

void AProjetilDePiscina::EndPlay(const EEndPlayReason::Type Motivo)
{
    if (Dona.IsValid()) { Dona->Esquecer(this); } // alguém o destruiu em vez de devolver: a vaga volta
    Super::EndPlay(Motivo);
}

void AProjetilDePiscina::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(AProjetilDePiscina, Voo);
}
```

## A piscina

```cpp demo/unreal/PiscinaDeProjeteis.h#cabecalho
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Emprestimos.h"
#include "ProjetilDePiscina.h"
#include "PiscinaDeProjeteis.generated.h"

/** Uma por Blueprint de projétil, colocada na fase. Chame Pegar no lugar de SpawnActor. */
UCLASS()
class APiscinaDeProjeteis : public AActor
{
    GENERATED_BODY()
public:
    /** Nulo quando a política é Recusar e acabou, ou quando esta máquina não enche a piscina. */
    UFUNCTION(BlueprintCallable, Category = "Piscina") AProjetilDePiscina* Pegar(const FVector& Onde, const FRotator& Giro, APawn* QuemAtirou);
    void Devolver(AProjetilDePiscina* Item) { if (Uso.Devolver(Item->Vaga())) { Item->Guardar(); } }
    void Prender(const AProjetilDePiscina* Item) { Uso.Prender(Item->Vaga()); }
    void Esquecer(const AProjetilDePiscina* Item) { Uso.Devolver(Item->Vaga()); }
    const FEmprestimos& Emprestimos() const { return Uso; }

    UPROPERTY(EditAnywhere, Category = "Piscina") TSubclassOf<AProjetilDePiscina> Classe;
    UPROPERTY(EditAnywhere, Category = "Piscina") int32 Tamanho = 360; // 600 por segundo que vivem 0,5 s, mais 20%
    UPROPERTY(EditAnywhere, Category = "Piscina") EFaltaNaPiscina QuandoFalta = EFaltaNaPiscina::ReciclarMaisAntigo;
    /** Em rede, para arma rápida: cada máquina enche a sua e desenha o tiro. O projétil fica sem Replicates e com Dano em 0. */
    UPROPERTY(EditAnywhere, Category = "Piscina") bool bSoDesenho = false;

protected:
    virtual void BeginPlay() override;
    virtual void EndPlay(const EEndPlayReason::Type Motivo) override;

private:
    void Criar(int32 Vaga);

    UPROPERTY() TArray<TObjectPtr<AProjetilDePiscina>> Itens; // um por vaga
    FEmprestimos Uso;
    bool bCheia = false;
};
```

```cpp demo/unreal/PiscinaDeProjeteis.cpp#corpo
#include "PiscinaDeProjeteis.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"

void APiscinaDeProjeteis::BeginPlay()
{
    Super::BeginPlay();
    // Em rede, quem cria é o servidor, e os projéteis chegam replicados. Só desenho é o contrário: o servidor dedicado não tem tela.
    if (IsNetMode(bSoDesenho ? NM_DedicatedServer : NM_Client)) { return; }
    bCheia = true;
    Uso.Comecar(Tamanho, QuandoFalta);
    for (int32 i = 0; i < Tamanho; i++) { Criar(i); }
}

void APiscinaDeProjeteis::Criar(int32 Vaga)
{
    FActorSpawnParameters Opcoes;
    Opcoes.Owner = this;
    Opcoes.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
    if (Vaga >= Itens.Num()) { Itens.SetNum(Vaga + 1); }
    Itens[Vaga] = GetWorld()->SpawnActor<AProjetilDePiscina>(Classe, GetActorLocation(), FRotator::ZeroRotator, Opcoes);
    if (Itens[Vaga]) { Itens[Vaga]->Preparar(this, Vaga); }
}

AProjetilDePiscina* APiscinaDeProjeteis::Pegar(const FVector& Onde, const FRotator& Giro, APawn* QuemAtirou)
{
    if (!bCheia) { return nullptr; }
    const int32 Vaga = Uso.Pegar();
    if (Vaga == INDEX_NONE) { return nullptr; }
    if (!Itens.IsValidIndex(Vaga) || !IsValid(Itens[Vaga])) { Criar(Vaga); } // cresceu, ou alguém destruiu o guardado
    AProjetilDePiscina* Item = Itens[Vaga];
    if (!Item) { Uso.Devolver(Vaga); return nullptr; } // falta escolher a Classe
    Item->Acordar(Onde, Giro, QuemAtirou);
    return Item;
}

void APiscinaDeProjeteis::EndPlay(const EEndPlayReason::Type Motivo)
{
    UE_LOG(LogTemp, Display, TEXT("%s: pico de %d em %d, %d faltas; tamanho sugerido %d"), *GetName(), Uso.PicoDeUso(), Tamanho, Uso.NumFaltas(), Uso.TamanhoSugerido());
    Super::EndPlay(Motivo);
}
```

Copie os cinco arquivos para `Source/<SeuJogo>/`. No `<SeuJogo>.Build.cs`: `Core`, `CoreUObject`, `Engine` e `Niagara`.

Na arma, troque `SpawnActor` por:

```cpp
// Piscina: UPROPERTY(EditInstanceOnly) TObjectPtr<APiscinaDeProjeteis>. Cano: o USceneComponent da ponta da arma. Trecho ilustrativo, não executado aqui.
Piscina->Pegar(Cano->GetComponentLocation(), Cano->GetComponentRotation(), DonoDaArma);
```

## O que ligar no editor

1. Crie um Blueprint filho de `ProjetilDePiscina`. Ponha a malha como filha de `Esfera`, sem colisão, e escolha o efeito em *Impacto*.
2. **Canal próprio:** em *Project Settings → Collision*, crie o *Object Channel* `Projetil`, com resposta *Block*, e um perfil `Projetil` com *Query Only*, *Object Type* `Projetil` e *Ignore* no próprio canal `Projetil`. Escolha esse perfil na `Esfera`. Sem isso, as balas de uma espingarda batem umas nas outras no cano.
3. Arraste um `PiscinaDeProjeteis` para a fase, um por Blueprint de projétil, e preencha *Classe*, *Tamanho* e *Quando Falta*. Com *World Partition*, desligue *Is Spatially Loaded* nele: senão a piscina some quando o jogador se afasta.
4. Procure `Destroy Actor` e *Initial Life Span* no projétil antigo. Troque o primeiro por *Devolver* e deixe o segundo em 0.

`FEmprestimos::TamanhoPara(600.f, 0.5f)` dá 360. Para achar o número jogando, ponha *Crescer*, jogue 5 minutos na parte mais cheia e pare: o Output Log mostra o pico, as faltas e o tamanho sugerido.

## O que sobra de uma vida para a outra

| Estado | Quem zera |
|---|---|
| lugar, giro, velocidade, colisão, Tick, quem atirou | `ProjetilDePiscina` |
| cor, alvo, dano extra, som | o seu Blueprint, em *Ao Nascer* |
| trilha em Niagara | *Ao Nascer*: *Activate* com *Reset* ligado. *Ao Guardar*: *Deactivate*. Senão ela risca a tela do lugar velho ao novo |
| `SetTimer` e *Delay* | ninguém: disparam com o ator escondido, na vida seguinte. Conte o tempo em `Tick`, ou limpe com `ClearAllTimersForObject` |
| evento de outro ator que este assina | assine no `BeginPlay`, uma vez. Em *Ao Nascer*, o efeito dobra a cada reuso |
| flecha cravada em um inimigo | ninguém: ela é solta e presa por você. Chame `DetachFromActor` antes de *Devolver*, senão ela some junto com o morto |

`BeginPlay` e `EndPlay` rodam uma vez só, e não a cada tiro.

## Em rede

1. No Blueprint do projétil, ligue *Replicates* e *Always Relevant*, e deixe *Replicate Movement* desligado. Só `Voo` viaja: um pacote no disparo e um no fim, e cada máquina move o seu.
2. *Always Relevant* não é enfeite. Um ator escondido e sem colisão deixa de ser relevante, e a engine o destrói no cliente depois de alguns segundos.
3. O servidor cria, devolve e dá o dano. O cliente só mostra.
4. **Arma rápida:** não replique o projétil. O cliente pede o disparo, o servidor confere e avisa todos com um RPC `Unreliable`, e cada máquina desenha o tiro: com Niagara, ou com uma `PiscinaDeProjeteis` de *So Desenho* ligado, cujo projétil tem *Replicates* desligado e *Dano* em 0.
5. Projétil que passa minutos guardado: ponha `SetNetDormancy(DORM_DormantAll)` em `Guardar` e `SetNetDormancy(DORM_Awake)` no começo de `Acordar`, antes de mudar `Voo`. Em arma que atira sem parar, não vale: acordar também custa.

## Ver a diferença

1. Meça em um jogo empacotado em *Development* ou *Test*, e não no editor.
2. Grave com o Unreal Insights 10 segundos atirando, com e sem a piscina. Procure `SpawnActor` nos quadros com tiro e a coleta de lixo nos quadros que engasgam.
3. `stat unit` mostra se o tempo é do *Game*. Se for do *Draw* ou da *GPU*, a piscina não muda nada.

Se os `SpawnActor` do pior quadro somam menos de 0,2 ms, a piscina não vai mudar nada que se veja (ponto de partida: pouco mais de 1% do quadro a 60 FPS).

## Conferir no editor

- Com o jogo rodando, o *Outliner* tem 360 projéteis antes do primeiro tiro, e continua com 360 depois de um minuto atirando.
- Atire duas vezes com o mesmo projétil: ponha *Tamanho* 1. O segundo tiro sai do cano e anda.
- Atire em dois inimigos encostados: cada bala dá dano uma vez.
- Olhe a trilha do segundo tiro em diante: ela começa no cano.
- `FX.DumpNCPoolInfo` no console lista os efeitos Niagara guardados e em uso.

## Só na Unreal

- **O segundo tiro nasce parado.** Ao bater, `StopSimulating` solta o `UpdatedComponent` do *Projectile Movement* e desliga o Tick dele. Reuso precisa de `SetUpdatedComponent` de novo.
- **O segundo tiro sai sem velocidade.** *Initial Speed* só é lido quando o componente inicia. Escreva `Velocity`.
- **A bala some depois da primeira vida.** *Initial Life Span* maior que 0 destrói o ator, mesmo guardado. A piscina cria outro no lugar, em jogo: se ela não para de criar sem faltas, é isto.
- **Esconder não desliga.** `SetActorHiddenInGame` só tira o desenho: colisão e Tick continuam. E desligar o Tick do ator não desliga o dos componentes.
- **`IgnoreActorWhenMoving` acumula.** Sem `ClearMoveIgnoreActors`, a bala reusada atravessa todos que já atiraram com ela.
- **Efeito Niagara guardado some depois de 3 minutos sem uso** (`FX.NiagaraComponentPool.KillUnusedTime`, 180 s). O primeiro tiro depois de uma pausa longa cria outro.
- **Bala rápida não pula parede:** o *Projectile Movement* varre o caminho inteiro. Se atravessa, é o perfil de colisão.

Fontes, abertas em 30/12/2026: [Niagara, piscina e escala](https://dev.epicgames.com/documentation/en-us/unreal-engine/scalability-and-best-practices-for-niagara), [ENCPoolMethod](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/Niagara/ENCPoolMethod), [coleta de lixo incremental](https://dev.epicgames.com/documentation/en-us/unreal-engine/incremental-garbage-collection-in-unreal-engine), [vida de um ator](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-actor-lifecycle), [UProjectileMovementComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UProjectileMovementComponent), [dormência de rede](https://dev.epicgames.com/documentation/en-us/unreal-engine/actor-network-dormancy-in-unreal-engine), [variáveis](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-console-variables-reference) e [comandos de console](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-console-commands-reference). A relevância do ator escondido, os timers e a leitura de *Initial Speed* são prática da área.
