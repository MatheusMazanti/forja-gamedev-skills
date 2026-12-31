# Porta, item no chão e bolsa

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9.

O pedido faz sempre o mesmo caminho: a tecla chama `UMaosEmRede::Usar`, no corpo do jogador; o servidor confere e chama `Usar` do objeto. A porta e o item não têm dono, e um RPC de cliente neles seria descartado sem aviso.

## O objeto que se usa

```cpp demo/unreal/ObjetoDeUso.h#objeto
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "ObjetoDeUso.generated.h"

/** Porta, alavanca, item no chão. Ele não tem dono, então nenhum cliente consegue mandar RPC por ele: o pedido sai de UMaosEmRede, no corpo do jogador. */
UCLASS(Abstract)
class AObjetoDeUso : public AActor
{
    GENERATED_BODY()
public:
    AObjetoDeUso() { bReplicates = true; }

    /** Só roda no servidor, com a distância já conferida. */
    virtual void Usar(APawn* Quem) {}

    UPROPERTY(EditDefaultsOnly, Category = "Uso") float Alcance = 250.f; // cm
};
```

```cpp demo/unreal/MaosEmRede.h#maos
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "RegrasDoPedido.h"
#include "MaosEmRede.generated.h"

class AObjetoDeUso;

/** No corpo do jogador, que é dele: por isso o pedido chega ao servidor. */
UCLASS(ClassGroup = (Rede), meta = (BlueprintSpawnableComponent))
class UMaosEmRede : public UActorComponent
{
    GENERATED_BODY()
public:
    UMaosEmRede();

    /** A tecla de usar chama, na máquina de quem joga. */
    UFUNCTION(BlueprintCallable, Category = "Uso") void Usar();
    /** O que está na frente agora. Serve também para mostrar o aviso na tela. */
    UFUNCTION(BlueprintCallable, Category = "Uso") AObjetoDeUso* NaFrente() const;

private:
    UFUNCTION(Server, Reliable) void ServerUsar(AObjetoDeUso* Objeto);

    FCadencia Ritmo{0.2, 0.}; // um botão martelado não enche a fila de RPC confiável
    FCadencia RitmoNoServidor{0.2, 0.6};
};
```

```cpp demo/unreal/MaosEmRede.cpp#maos-corpo
#include "MaosEmRede.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "ObjetoDeUso.h"
#include "VidaEmRede.h"

UMaosEmRede::UMaosEmRede() { SetIsReplicatedByDefault(true); }

AObjetoDeUso* UMaosEmRede::NaFrente() const
{
    const APawn* Corpo = Cast<APawn>(GetOwner());
    if (!Corpo) { return nullptr; }
    const FVector Olhos = Corpo->GetPawnViewLocation();
    FHitResult Toque;
    GetWorld()->SweepSingleByChannel(Toque, Olhos, Olhos + Corpo->GetControlRotation().Vector() * 250., FQuat::Identity, ECC_Visibility, FCollisionShape::MakeSphere(20.f), FCollisionQueryParams(TEXT("Usar"), false, Corpo));
    return Cast<AObjetoDeUso>(Toque.GetActor());
}

void UMaosEmRede::Usar()
{
    AObjetoDeUso* Objeto = NaFrente();
    if (Objeto && Ritmo.Passa(GetWorld()->GetTimeSeconds())) { ServerUsar(Objeto); }
}

void UMaosEmRede::ServerUsar_Implementation(AObjetoDeUso* Objeto)
{
    APawn* Corpo = Cast<APawn>(GetOwner());
    if (!Corpo || !IsValid(Objeto) || UVidaEmRede::Morto(Corpo)) { return; } // o que outro jogador acabou de pegar chega nulo
    if (!FDistanciaPermitida().Vale(Corpo->GetDistanceTo(Objeto), Objeto->Alcance, Corpo->GetVelocity().Size())) { return; }
    if (RitmoNoServidor.Passa(GetWorld()->GetTimeSeconds())) { Objeto->Usar(Corpo); }
}
```

`FCadencia` e `FDistanciaPermitida` estão em `RegrasDoPedido.h`, publicado em [tiro.md](tiro.md). A malha do objeto precisa bloquear o canal *Visibility*, que é o padrão de *BlockAll*.

## A porta que lembra quando mudou

```cpp demo/unreal/PortaNoTempo.h#porta-tempo
#pragma once
#include "CoreMinimal.h"
#include "PortaNoTempo.generated.h"

/** Diz se a porta está aberta e desde quando, no relógio do servidor. Cada máquina calcula o ângulo sozinha, e quem chega depois também. */
USTRUCT()
struct FPortaNoTempo
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, NotReplicated, Category = "Porta") bool bComecaAberta = false; // vem da fase, em cada máquina, e não muda durante o jogo
    UPROPERTY() int32 Viradas = 0;       // só cresce: a quem entra, a engine não manda o campo que voltou ao valor da classe
    UPROPERTY() double MudouEm = -1000.; // s

    bool Aberta() const { return bComecaAberta != (Viradas % 2 != 0); }

    bool Parou(double Agora, double Duracao) const { return Agora - MudouEm >= Duracao; }

    /** 0 é fechada, 1 é aberta. */
    double Abertura(double Agora, double Duracao) const
    {
        const double Passou = Agora - MudouEm;
        const double Fracao = Passou < -1. ? 1. : FMath::Clamp(Passou / Duracao, 0., 1.); // muito no futuro: o relógio do servidor ainda não chegou, então mostre o fim
        return Aberta() ? Fracao : 1. - Fracao;
    }

    /** Só no servidor. No meio do caminho, volta de onde está, sem pulo. */
    void Virar(double Agora, double Duracao)
    {
        const double Onde = Abertura(Agora, Duracao);
        Viradas++;
        MudouEm = Agora - Duracao * (Aberta() ? Onde : 1. - Onde);
    }
};
```

```cpp demo/unreal/PortaEmRede.h#porta
#pragma once
#include "CoreMinimal.h"
#include "ObjetoDeUso.h"
#include "PortaNoTempo.h"
#include "PortaEmRede.generated.h"

class UStaticMeshComponent;

UCLASS()
class APortaEmRede : public AObjetoDeUso
{
    GENERATED_BODY()
public:
    APortaEmRede();
    virtual void Tick(float Dt) override;
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
    virtual void Usar(APawn* Quem) override;

protected:
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Porta") TObjectPtr<UStaticMeshComponent> Folha; // a malha, com o pivô na dobradiça
    UPROPERTY(EditAnywhere, Category = "Porta") float Angulo = 95.f;   // graus
    UPROPERTY(EditAnywhere, Category = "Porta") float Duracao = 0.4f;  // s

private:
    UFUNCTION() void OnRep_Estado();

    UPROPERTY(EditAnywhere, Category = "Porta", ReplicatedUsing = OnRep_Estado) FPortaNoTempo Estado; // os dois campos viajam juntos
};
```

```cpp demo/unreal/PortaEmRede.cpp#porta-corpo
#include "PortaEmRede.h"
#include "Components/StaticMeshComponent.h"
#include "Net/UnrealNetwork.h"
#include "Relogio.h"

APortaEmRede::APortaEmRede()
{
    PrimaryActorTick.bCanEverTick = true;
    NetDormancy = DORM_Initial; // posta na fase e quase sempre parada: não gasta servidor. Porta criada durante o jogo pede DORM_DormantAll
    RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Batente"));
    Folha = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Folha"));
    Folha->SetupAttachment(RootComponent);
}

void APortaEmRede::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(APortaEmRede, Estado);
}

void APortaEmRede::Usar(APawn* Quem)
{
    FlushNetDormancy(); // antes de mudar, e não depois
    Estado.Virar(RelogioDoServidor(GetWorld()), Duracao);
    OnRep_Estado(); // no servidor, ninguém chama por nós
}

void APortaEmRede::OnRep_Estado() { SetActorTickEnabled(true); }

// Em todas as máquinas: no servidor também, porque é nele que a porta bloqueia a passagem.
void APortaEmRede::Tick(float Dt)
{
    Super::Tick(Dt);
    const double Agora = RelogioDoServidor(GetWorld());
    Folha->SetRelativeRotation(FRotator(0., Angulo * Estado.Abertura(Agora, Duracao), 0.));
    if (Estado.Parou(Agora, Duracao)) { SetActorTickEnabled(false); }
}
```

Por que não um `bool` e uma animação no `OnRep`: quem entra depois veria a porta abrir sozinha minutos mais tarde. E `HasActorBegunPlay()` não resolve, porque a porta já está na fase do cliente e pode começar antes de a primeira notícia do servidor chegar.

Para a porta começar aberta, marque `bComecaAberta` na fase. O mesmo desenho serve para ponte, elevador de ida única, planta que cresce e bomba com contagem: guarde quando começou, e calcule o resto.

## O item no chão

```cpp demo/unreal/ItemEmRede.h#item
#pragma once
#include "CoreMinimal.h"
#include "ObjetoDeUso.h"
#include "ItemEmRede.generated.h"

UCLASS()
class AItemEmRede : public AObjetoDeUso
{
    GENERATED_BODY()
public:
    AItemEmRede();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
    virtual void Usar(APawn* Quem) override;
    void Encher(FName QualTipo, int32 Quanto); // só no servidor

protected:
    virtual void BeginPlay() override;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Replicated, Category = "Item") FName Tipo;
    UPROPERTY(EditAnywhere, Category = "Item") int32 ComecaCom = 1;
    UPROPERTY(BlueprintReadOnly, Replicated, Category = "Item") int32 Quantos = 0; // o que resta. Sem EditAnywhere: se voltasse ao valor da classe, quem entra depois leria o da fase
};
```

```cpp demo/unreal/ItemEmRede.cpp#item-corpo
#include "ItemEmRede.h"
#include "BolsaEmRede.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PlayerState.h"
#include "Net/UnrealNetwork.h"

AItemEmRede::AItemEmRede()
{
    NetDormancy = DORM_DormantAll;
    RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Raiz")); // a malha e a colisão vêm do Blueprint filho
}

void AItemEmRede::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(AItemEmRede, Tipo);
    DOREPLIFETIME(AItemEmRede, Quantos);
}

void AItemEmRede::BeginPlay()
{
    Super::BeginPlay();
    if (HasAuthority()) { Encher(Tipo, ComecaCom); }
}

void AItemEmRede::Encher(FName QualTipo, int32 Quanto)
{
    FlushNetDormancy();
    Tipo = QualTipo; Quantos = Quanto;
}

// Dois jogadores no mesmo quadro: o servidor atende um de cada vez, e o segundo encontra o que sobrou.
void AItemEmRede::Usar(APawn* Quem)
{
    const APlayerState* Jogador = Quem ? Quem->GetPlayerState() : nullptr;
    UBolsaEmRede* Bolsa = Jogador ? Jogador->FindComponentByClass<UBolsaEmRede>() : nullptr;
    if (!Bolsa) { return; }
    const int32 Sobrou = Bolsa->Guardar(Tipo, Quantos);
    if (Sobrou > 0) { Encher(Tipo, Sobrou); } else { Destroy(); }
}
```

A quantidade posta na fase é `ComecaCom`. No Blueprint do item, ponha a base da malha na raiz: é ela que encosta no chão ao ser largado.

## A bolsa, em Fast Array

Uma `TArray` comum também replica, e para meia dúzia de itens que quase não mudam ela basta. O Fast Array manda só o item que mudou, e avisa por item. A regra é uma: **toda mudança é marcada**. Por isso `Itens` é privado, e só as funções da lista mexem nele.

```cpp demo/unreal/BolsaEmRede.h#bolsa
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Net/Serialization/FastArraySerializer.h"
#include "BolsaEmRede.generated.h"

class AItemEmRede;

USTRUCT(BlueprintType)
struct FItemDaBolsa : public FFastArraySerializerItem
{
    GENERATED_BODY()

    UPROPERTY(BlueprintReadOnly, Category = "Bolsa") FName Tipo;        // a linha da sua Data Table
    UPROPERTY(BlueprintReadOnly, Category = "Bolsa") int32 Quantos = 0;
    UPROPERTY(BlueprintReadOnly, Category = "Bolsa") int32 Casa = 0;    // o lugar na tela: a ordem da lista muda de uma máquina para outra
};

/** A lista que viaja. Só o item que mudou vai pela rede, e só se alguém o marcar: por isso ninguém mexe em Itens fora daqui. */
USTRUCT()
struct FListaDaBolsa : public FFastArraySerializer
{
    GENERATED_BODY()

    /** Devolve o que não coube. */
    int32 Guardar(FName Tipo, int32 Quantos, int32 Pilha, int32 Casas);
    /** Devolve quantos saíram. */
    int32 Tirar(int32 Casa, int32 Quantos);
    void CopiarDe(const FListaDaBolsa& Outra);
    const FItemDaBolsa* Na(int32 Casa) const { return Itens.FindByPredicate([Casa](const FItemDaBolsa& I) { return I.Casa == Casa; }); }
    const TArray<FItemDaBolsa>& Todos() const { return Itens; }

    bool NetDeltaSerialize(FNetDeltaSerializeInfo& Info) { return FFastArraySerializer::FastArrayDeltaSerialize<FItemDaBolsa, FListaDaBolsa>(Itens, Info, *this); }

private:
    void Novo(FName Tipo, int32 Quantos, int32 Casa);

    UPROPERTY() TArray<FItemDaBolsa> Itens;
};

/** Sem isto, a engine não chama NetDeltaSerialize. */
template <>
struct TStructOpsTypeTraits<FListaDaBolsa> : public TStructOpsTypeTraitsBase2<FListaDaBolsa>
{
    enum { WithNetDeltaSerializer = true };
};

DECLARE_DYNAMIC_MULTICAST_DELEGATE(FAoMudarBolsa);

/** Mora no Player State: sobrevive à morte do corpo, e só o dono recebe a lista. */
UCLASS(ClassGroup = (Rede), meta = (BlueprintSpawnableComponent))
class UBolsaEmRede : public UActorComponent
{
    GENERATED_BODY()
public:
    UBolsaEmRede();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

    /** Só no servidor. Devolve o que não coube. */
    int32 Guardar(FName Tipo, int32 Quantos);
    void CopiarDe(const UBolsaEmRede& Outra);

    /** O botão da tela chama. O servidor confere tudo de novo. */
    UFUNCTION(BlueprintCallable, Category = "Bolsa") void Largar(int32 Casa, int32 Quantos);
    UFUNCTION(BlueprintCallable, Category = "Bolsa") TArray<FItemDaBolsa> Itens() const { return Lista.Todos(); }
    UPROPERTY(BlueprintAssignable, Category = "Bolsa") FAoMudarBolsa AoMudar;

protected:
    UPROPERTY(EditDefaultsOnly, Category = "Bolsa") int32 Casas = 12;
    UPROPERTY(EditDefaultsOnly, Category = "Bolsa") int32 Pilha = 20;
    UPROPERTY(EditDefaultsOnly, Category = "Bolsa") TSubclassOf<AItemEmRede> NoChao; // o Blueprint do item largado

private:
    UFUNCTION(Server, Reliable) void ServerLargar(int32 Casa, int32 Quantos);
    UFUNCTION() void OnRep_Lista();
    void Mudou();

    UPROPERTY(ReplicatedUsing = OnRep_Lista) FListaDaBolsa Lista;
};
```

```cpp demo/unreal/ListaDaBolsa.cpp#lista-corpo
#include "BolsaEmRede.h"

// A lista fica fora de BolsaEmRede.cpp para o teste não precisar do componente.

void FListaDaBolsa::Novo(FName Tipo, int32 Quantos, int32 Casa)
{
    FItemDaBolsa& Item = Itens[Itens.Add(FItemDaBolsa())];
    Item.Tipo = Tipo; Item.Quantos = Quantos; Item.Casa = Casa;
    MarkItemDirty(Item);
}

int32 FListaDaBolsa::Guardar(FName Tipo, int32 Quantos, int32 Pilha, int32 Casas)
{
    if (Tipo.IsNone() || Quantos <= 0) { return 0; }
    for (FItemDaBolsa& Item : Itens) // primeiro completa as pilhas
    {
        const int32 Cabe = Item.Tipo == Tipo ? FMath::Clamp(Pilha - Item.Quantos, 0, Quantos) : 0;
        if (Cabe == 0) { continue; }
        Item.Quantos += Cabe; Quantos -= Cabe;
        MarkItemDirty(Item);
    }
    for (int32 Casa = 0; Casa < Casas && Quantos > 0; Casa++)
    {
        if (Na(Casa)) { continue; }
        const int32 Cabe = FMath::Min(Pilha, Quantos);
        Novo(Tipo, Cabe, Casa);
        Quantos -= Cabe;
    }
    return Quantos;
}

int32 FListaDaBolsa::Tirar(int32 Casa, int32 Quantos)
{
    const int32 Lugar = Itens.IndexOfByPredicate([Casa](const FItemDaBolsa& I) { return I.Casa == Casa; });
    if (Lugar == INDEX_NONE || Quantos <= 0) { return 0; } // quantidade negativa criaria itens
    const int32 Saem = FMath::Min(Quantos, Itens[Lugar].Quantos);
    Itens[Lugar].Quantos -= Saem;
    if (Itens[Lugar].Quantos > 0) { MarkItemDirty(Itens[Lugar]); }
    else { Itens.RemoveAtSwap(Lugar); MarkArrayDirty(); } // quem sai não pode ser marcado: marca-se a lista
    return Saem;
}

void FListaDaBolsa::CopiarDe(const FListaDaBolsa& Outra)
{
    Itens.Empty();
    MarkArrayDirty();
    for (const FItemDaBolsa& Item : Outra.Itens) { Novo(Item.Tipo, Item.Quantos, Item.Casa); }
}
```

```cpp demo/unreal/BolsaEmRede.cpp#bolsa-corpo
#include "BolsaEmRede.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PlayerState.h"
#include "ItemEmRede.h"
#include "Net/UnrealNetwork.h"

// A engine cria o item onde mandarem, mesmo dentro da parede. O lugar livre vem daqui: à frente do corpo, antes do que houver no caminho, e no chão.
static FVector ChaoParaLargar(const APawn* Corpo)
{
    const FVector Centro = Corpo->GetActorLocation(), Frente = Centro + Corpo->GetActorForwardVector() * 80.;
    const FCollisionQueryParams Sem(TEXT("Largar"), false, Corpo);
    FHitResult Toque;
    const bool bBateu = Corpo->GetWorld()->SweepSingleByChannel(Toque, Centro, Frente, FQuat::Identity, ECC_Pawn, FCollisionShape::MakeSphere(20.f), Sem);
    const FVector Livre = bBateu ? FVector(Toque.Location) : Frente;
    for (const FVector& DeCima : {Livre, Centro}) // na beira de um buraco, cai aos pés de quem largou
    {
        if (Corpo->GetWorld()->LineTraceSingleByChannel(Toque, DeCima, DeCima - FVector(0., 0., 300.), ECC_Pawn, Sem)) { return Toque.ImpactPoint; }
    }
    return Centro;
}

UBolsaEmRede::UBolsaEmRede() { SetIsReplicatedByDefault(true); }

void UBolsaEmRede::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME_CONDITION(UBolsaEmRede, Lista, COND_OwnerOnly); // ninguém mais precisa saber, e quem espia a rede não descobre
}

void UBolsaEmRede::OnRep_Lista() { AoMudar.Broadcast(); }

void UBolsaEmRede::Mudou()
{
    AoMudar.Broadcast();         // o OnRep não roda no servidor, e quem hospeda também tem tela
    GetOwner()->ForceNetUpdate(); // o Player State é conferido poucas vezes por segundo
}

int32 UBolsaEmRede::Guardar(FName Tipo, int32 Quantos)
{
    if (!GetOwner()->HasAuthority()) { return Quantos; }
    const int32 Sobrou = Lista.Guardar(Tipo, Quantos, Pilha, Casas);
    if (Sobrou != Quantos) { Mudou(); }
    return Sobrou;
}

void UBolsaEmRede::CopiarDe(const UBolsaEmRede& Outra)
{
    Lista.CopiarDe(Outra.Lista);
    Mudou();
}

void UBolsaEmRede::Largar(int32 Casa, int32 Quantos) { ServerLargar(Casa, Quantos); }

void UBolsaEmRede::ServerLargar_Implementation(int32 Casa, int32 Quantos)
{
    const APlayerState* Jogador = Cast<APlayerState>(GetOwner());
    const APawn* Corpo = Jogador ? Jogador->GetPawn() : nullptr;
    const FItemDaBolsa* Item = Lista.Na(Casa);
    if (!Corpo || !Item || !NoChao) { return; }
    const FName Tipo = Item->Tipo; // Tirar pode apagar o item
    const int32 Saem = Lista.Tirar(Casa, Quantos);
    if (Saem == 0) { return; }
    AItemEmRede* Caido = GetWorld()->SpawnActor<AItemEmRede>(NoChao, ChaoParaLargar(Corpo), FRotator::ZeroRotator);
    if (Caido) { Caido->Encher(Tipo, Saem); } // antes do fim do quadro: já nasce certo nos clientes
    else { Lista.Guardar(Tipo, Saem, Pilha, Casas); } // só se o Blueprint do item recusar nascer encostado em algo: volta para a bolsa
    Mudou();
}
```

A bolsa mora no Player State, que tem dono: `ServerLargar` chega. No personagem também funcionaria, e a bolsa morreria com ele.

**Aviso de "+3 flechas":** escreva `void PostReplicatedAdd(const FFastArraySerializer& Lista)` e `PostReplicatedChange` dentro de `FItemDaBolsa`. A engine as chama no cliente, por item. Elas também rodam para a lista inteira quando o jogador entra: ignore a primeira vez, ou ele vê doze avisos.

## Conferir no editor

- Três clientes: um abre a porta, e dois a apertam no meio do caminho. Ela inverte sem pulo, igual nas três telas.
- Entre com o quarto cliente: porta aberta no primeiro quadro em que aparece. Repita com uma porta posta com `bComecaAberta` e fechada durante o jogo: ele a vê fechada.
- Largue um item encostado em uma parede e na beira de um buraco: ele fica no chão, do seu lado.
- `net.DormancyValidate 2` no servidor, abrindo portas e pegando itens: nenhum aviso.
- Na bolsa de um, pegue 45 flechas: três casas, 20, 20 e 5. Olhe a bolsa dele em outro cliente: vazia, porque só o dono recebe.
- Pegue o mesmo item com dois jogadores ao mesmo tempo, com 100 ms de atraso.

## Só na Unreal

- **Variável replicada e editada na instância** que volta ao valor da classe durante o jogo não chega a quem entra depois: o servidor compara com a classe, e o cliente fica com o que leu da fase. Separe os dois, como `bComecaAberta` e `Viradas`. A Epic registrou isso como defeito, em UE-72006 (lido só no resumo da busca; a documentação não fala disso).
- **`SpawnActor` cria o ator mesmo dentro da parede.** O padrão de `SpawnCollisionHandlingMethod` é *AlwaysSpawn*: não espere nulo.
- **Porta criada durante o jogo com `DORM_Initial` não aparece para ninguém.** Esse valor é só para ator posto na fase.
- **`FlushNetDormancy` depois de mudar** costuma funcionar, menos em Fast Array dormente, em que a mudança se perde. A Epic avisa na página de dormência.
- **Marcar o item que saiu** com `MarkItemDirty` não faz nada: ao tirar, é `MarkArrayDirty`.
- **`TStructOpsTypeTraits` esquecido:** compila, e a lista replica como struct comum, sem os avisos por item.
- **Guardar ponteiro para item da lista** (`FItemDaBolsa*`) entre chamadas: a lista muda de lugar na memória. Guarde a casa.
- **Limite de 2.048 mudanças por atualização** (`net.MaxNumberOfAllowedTArrayChangesPerUpdate`). Um mundo de blocos não cabe em uma lista só.
