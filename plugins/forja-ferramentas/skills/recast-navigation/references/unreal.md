# Recast Navigation na Unreal

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9, sem plugin extra.

O navmesh sai do Recast, e o ator que o guarda na fase se chama `RecastNavMesh-Default`. O caminho, o desvio e a caminhada também já vêm prontos: `MoveTo` no `AAIController`. O que falta é decidir quando pedir outro caminho e saber se o agente chegou, travou ou não tem como chegar. Essa decisão fica em `Percurso.h`, sem ator nenhum, testada a 30, 60 e 144 quadros por segundo em [demo/unreal/PercursoTestes.cpp](../demo/unreal/PercursoTestes.cpp).

**Um inimigo só, em Blueprint?** O nó *AI Move To* basta: ele dá *On Success* e *On Fail*. Use o código abaixo quando muitos perseguem o mesmo alvo, ou quando o alvo pode ficar sem acesso.

## O que ligar no editor

1. Arraste um *Nav Mesh Bounds Volume* e aumente até cobrir a área jogável. O navmesh sai na hora. A tecla `P` o pinta de verde.
2. Em *Project Settings → Navigation Mesh → Generation*:

| Campo | Valor |
|---|---|
| *Agent Radius*, *Agent Height*, *Agent Max Slope* | 50; 175; 45 |
| *Nav Mesh Resolution Params → Default → Agent Max Step Height* | 25. Os campos soltos de degrau e de célula ficaram obsoletos: valem os desta estrutura |
| *Nav Mesh Resolution Params → Default → Cell Size* | de 17 a 25, que é de 1/3 a 1/2 do raio |
| *Tile Size UU* | de 32 a 128 células: 1000 serve para célula de 20 |
| *Runtime → Runtime Generation* | *Static*, se o mapa não muda. Veja a tabela de mapa que muda |

3. A fase que já tinha navmesh guarda os valores antigos no `RecastNavMesh-Default`. Apague esse ator ou mude os valores nele, e refaça em *Build → Build Paths*.
4. No personagem: cápsula com 40 a 50 de raio e *Max Step Height* do *Character Movement* maior que os 25 do navmesh. Senão, o caminho sobe um degrau que o corpo não vence.

Quem é muito maior ou menor pede outro agente em *Project Settings → Navigation System → Supported Agents*, com o raio e a altura dele. A engine cria um navmesh por agente e escolhe pela cápsula de quem anda.

## Percurso.h, a decisão

```cpp demo/unreal/Percurso.h#percurso
#pragma once
#include "CoreMinimal.h"
#include "Percurso.generated.h"

UENUM(BlueprintType)
enum class ESituacaoDoPercurso : uint8 { SemPedido, Andando, Chegou, SemAcesso, SemCaminho, Travou };

/** O que se lê da engine em um quadro. */
struct FLeituraDoPercurso
{
    FVector Pes = FVector::ZeroVector;  // do agente, no chão
    FVector Alvo = FVector::ZeroVector;
    FVector Fim = FVector::ZeroVector;  // onde acaba o caminho que a engine achou
    bool bParcial = false;       // esse caminho para antes do alvo
    bool bSemCaminho = false;    // a engine não achou caminho nenhum
};

/** Decide quando pedir outro caminho e diz se o agente chegou, travou ou não tem como chegar. */
USTRUCT(BlueprintType)
struct FPercurso
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, Category = "Percurso") float Raio = 50.f;        // cm, o do agente
    UPROPERTY(EditAnywhere, Category = "Percurso") float Chegada = 60.f;     // cm que ainda podem faltar
    UPROPERTY(EditAnywhere, Category = "Percurso") float Folga = 30.f;       // cm a mais para voltar a andar: sem ela, ele treme na borda da chegada
    UPROPERTY(EditAnywhere, Category = "Percurso") float Intervalo = 0.25f;  // s entre dois caminhos
    UPROPERTY(EditAnywhere, Category = "Percurso") float SemSaida = 1.f;     // s entre dois caminhos quando não há como chegar: essa busca percorre o mapa inteiro
    UPROPERTY(EditAnywhere, Category = "Percurso") float AlvoAndou = 50.f;   // cm que o alvo anda até valer um caminho novo
    UPROPERTY(EditAnywhere, Category = "Percurso") float Paciencia = 1.f;    // s sem sair do lugar até contar como travado
    UPROPERTY(EditAnywhere, Category = "Percurso") int32 Grupo = 10;         // quantos vão para o mesmo alvo

    ESituacaoDoPercurso Agora() const { return Situacao; }
    /** Raio do círculo que o grupo parado ocupa em volta do alvo, com 30% de chão vazio: 4,2 m para 50 agentes. */
    float EmVolta() const { return FMath::Max(Chegada, Raio * FMath::Sqrt(Grupo / 0.7f)); }

    /** Espalha os pedidos no tempo: cem agentes criados juntos não calculam no mesmo quadro. */
    void Comecar(int32 Indice)
    {
        Relogio = FMath::Fmod(Indice * 0.618034f, 1.f) * Intervalo;
        Parado = 0.f;
        bPediu = bEsperando = bRetomar = false;
        Situacao = ESituacaoDoPercurso::SemPedido;
    }

    /** Chame uma vez por quadro. Devolve true quando é hora de MoveTo(L.Alvo). */
    bool Passo(const FLeituraDoPercurso& L, float Dt)
    {
        Situacao = Avaliar(L, Dt);
        DesdePedido += Dt;
        Relogio += Dt;
        if (Relogio < Intervalo) { return false; }
        Relogio = FMath::Fmod(Relogio, Intervalo);
        if (!Precisa(L)) { return false; }
        if (!bPediu) { Ancora = L.Pes; }
        if (!bPediu || Mudou(L)) { ParouCom = Chegada; } // alvo em outro lugar: quem estava na fila tenta chegar mais perto
        Pedido = L.Alvo;
        DesdePedido = 0.f;
        bRetomar = false;
        return bPediu = bEsperando = true;
    }

private:
    bool Precisa(const FLeituraDoPercurso& L) const
    {
        if (!bPediu || bRetomar) { return true; }
        if (L.bParcial || L.bSemCaminho || Situacao == ESituacaoDoPercurso::Travou) { return DesdePedido >= SemSaida; }
        return Mudou(L);
    }

    ESituacaoDoPercurso Avaliar(const FLeituraDoPercurso& L, float Dt)
    {
        using E = ESituacaoDoPercurso;
        if (!bPediu) { return E::SemPedido; }
        const bool bResposta = bEsperando, bEstava = Situacao == E::Chegou || Situacao == E::SemAcesso;
        bEsperando = false;
        if (L.bSemCaminho && (bResposta || !bEstava)) { return E::SemCaminho; }
        const float Resta = static_cast<float>(FVector::Dist(L.Pes, L.Fim));
        if (Resta > (bEstava ? ParouCom + Folga : Chegada))
        {
            bRetomar = bRetomar || bEstava; // empurraram quem já tinha parado, e o caminho dele não existe mais
            if (Saiu(L)) { Ancora = L.Pes; Parado = 0.f; return E::Andando; }
            Parado += Dt;
            if (Parado < Paciencia) { return Situacao == E::Travou ? E::Travou : E::Andando; }
            if (Resta > EmVolta()) { return E::Travou; }
            ParouCom = Resta; // parou na fila de quem já chegou: vale como chegada
        }
        if (!bEstava || bResposta) { Ancora = L.Pes; }
        Parado = 0.f;
        return L.bParcial ? E::SemAcesso : E::Chegou;
    }

    bool Mudou(const FLeituraDoPercurso& L) const { return FVector::Dist(L.Alvo, Pedido) > AlvoAndou; }
    bool Saiu(const FLeituraDoPercurso& L) const { return FVector::Dist2D(L.Pes, Ancora) > Raio; }

    ESituacaoDoPercurso Situacao = ESituacaoDoPercurso::SemPedido;
    FVector Pedido = FVector::ZeroVector, Ancora = FVector::ZeroVector; // sem valor, FVector nasce com lixo da memória, e não com zero
    float Relogio = 0.f, DesdePedido = 0.f, Parado = 0.f, ParouCom = 0.f;
    bool bPediu = false, bEsperando = false, bRetomar = false;
};
```

## O controlador

```cpp demo/unreal/ControladorPerseguidor.h#cabecalho
#pragma once
#include "CoreMinimal.h"
#include "DetourCrowdAIController.h"
#include "Percurso.h"
#include "ControladorPerseguidor.generated.h"

/** Leva o corpo até o alvo, desviando dos outros. Leia Situacao() para escolher o que o inimigo faz. */
UCLASS()
class AControladorPerseguidor : public ADetourCrowdAIController
{
    GENERATED_BODY()
public:
    AControladorPerseguidor(const FObjectInitializer& Inicializador);
    virtual void Tick(float Dt) override;

    UFUNCTION(BlueprintCallable, Category = "Percurso") void Seguir(AActor* Novo) { Alvo = Novo; }
    UFUNCTION(BlueprintPure, Category = "Percurso") ESituacaoDoPercurso Situacao() const { return Percurso.Agora(); }
    /** Falso assim que se sabe que o caminho para antes do alvo, muito antes de o corpo chegar lá. */
    UFUNCTION(BlueprintPure, Category = "Percurso") bool Alcanca() const { return !bParcial && !bSemCaminho; }

    UPROPERTY(EditAnywhere, Category = "Percurso") FPercurso Percurso;

protected:
    virtual void OnPossess(APawn* Corpo) override;

private:
    UPROPERTY() TObjectPtr<AActor> Alvo;
    FVector Fim = FVector::ZeroVector;
    bool bParcial = false, bSemCaminho = false;
};
```

```cpp demo/unreal/ControladorPerseguidor.cpp#corpo
#include "ControladorPerseguidor.h"
#include "GameFramework/Pawn.h"
#include "NavigationData.h"

AControladorPerseguidor::AControladorPerseguidor(const FObjectInitializer& Inicializador) : Super(Inicializador) { PrimaryActorTick.bCanEverTick = true; }

void AControladorPerseguidor::OnPossess(APawn* Corpo)
{
    Super::OnPossess(Corpo);
    static int32 Criados = 0;
    Percurso.Comecar(Criados++);
    bParcial = bSemCaminho = false;
}

void AControladorPerseguidor::Tick(float Dt)
{
    Super::Tick(Dt);
    const APawn* Corpo = GetPawn();
    if (!Alvo || !Corpo) { return; }
    const APawn* AlvoComPes = Cast<APawn>(Alvo);

    const FNavPathSharedPtr Caminho = GetPathFollowingComponent()->GetPath();
    if (Caminho.IsValid()) { Fim = Caminho->GetEndLocation(); bParcial = Caminho->IsPartial(); } // lido todo quadro: quando o navmesh muda, a engine refaz o caminho sozinha

    FLeituraDoPercurso L;
    L.Pes = Corpo->GetNavAgentLocation(); // e não GetActorLocation: o centro da cápsula fica a quase 1 m do chão
    L.Alvo = AlvoComPes ? AlvoComPes->GetNavAgentLocation() : Alvo->GetActorLocation();
    L.Fim = Fim;
    L.bParcial = bParcial;
    L.bSemCaminho = bSemCaminho;
    if (Percurso.Passo(L, Dt))
    {
        FAIMoveRequest Ordem(L.Alvo);
        Ordem.SetAcceptanceRadius(Percurso.Chegada - 10.f).SetReachTestIncludesAgentRadius(false); // para um pouco antes da borda, e não em cima dela
        const FPathFollowingRequestResult Resposta = MoveTo(Ordem);
        bSemCaminho = Resposta.Code == EPathFollowingRequestResult::Failed;
        if (Resposta.Code == EPathFollowingRequestResult::AlreadyAtGoal) { Fim = L.Alvo; bParcial = false; }
    }
    const bool bParar = Situacao() == ESituacaoDoPercurso::Chegou || Situacao() == ESituacaoDoPercurso::SemAcesso;
    if (bParar && GetMoveStatus() != EPathFollowingStatus::Idle) { StopMovement(); }
}
```

Copie os três arquivos para `Source/<SeuJogo>/`. No `<SeuJogo>.Build.cs`: `Core`, `CoreUObject`, `Engine`, `AIModule`, `NavigationSystem` e `GameplayTasks`. No Blueprint do inimigo, escolha `ControladorPerseguidor` em *AI Controller Class* e *Placed in World or Spawned* em *Auto Possess AI*. No *Begin Play* do inimigo, chame `Seguir` com o alvo: *Get AI Controller*, *Cast To ControladorPerseguidor*, *Seguir*.

Serve para quem só persegue, como um zumbi ou um bicho de estimação. **Não o use no lugar do `ControladorDoInimigo` de `enemy-ai`:** aquele já pede os próprios caminhos, com patrulha e despiste. Se quiser só o desvio, troque a classe mãe dele por `ADetourCrowdAIController`.

Leia `Situacao()` para decidir o que o inimigo faz:

| Situação | Quando | O que o inimigo faz |
|---|---|---|
| `SemPedido` | o primeiro caminho sai em até 0,25 s | espera |
| `Andando` | | anda |
| `Chegou` | faltam 60 cm ou menos, ou ele parou na fila de quem já chegou | ataca |
| `SemAcesso` | parou no ponto mais próximo de um alvo que não dá para alcançar | atira, provoca ou desiste |
| `SemCaminho` | não há navmesh perto do alvo, ou perto dele | volta para a ronda |
| `Travou` | passou 1 s sem sair do lugar | nada: ele já pede outro caminho por segundo. Se durar 3 s, desista do alvo |

Em `Grupo`, ponha quantos vão para o mesmo alvo. Com 50, quem parar a até 4,2 m conta como chegado; com 1, só vale a chegada. Os 60 cm de `Chegada` servem para um ponto no chão. Se o alvo tem corpo, os dois se encostam antes: use a soma dos raios mais 20, como 104 para duas cápsulas de 42.

## Mapa que muda

*Runtime Generation* tem três modos que servem:

| Modo | O que faz | Use quando |
|---|---|---|
| *Static* | assado no editor, não muda em jogo | o mapa não muda |
| *Dynamic Modifiers Only* | mudam só custo e bloqueio, com *Nav Modifier* e links; não nasce chão novo. A documentação fala em até 50% menos custo por pedaço | porta, barricada, fogo |
| *Dynamic* | refaz os pedaços onde a geometria mudou | parede que cai, mapa gerado |

| O que muda | Faça |
|---|---|
| porta que fecha | componente *Nav Modifier* no Blueprint da porta. Fechada, *Set Area Class* com `NavArea_Null`; aberta, `NavArea_Default` |
| lama, fogo | *Nav Modifier Volume* com uma *Nav Area* sua, de custo maior. `NavArea_Obstacle` já vem com custo alto |
| vão, pulo, queda de plataforma | *Nav Link Proxy*, com as pontas no verde. Desde a 5.5, *Generate Nav Links* no `RecastNavMesh-Default` cria links sozinho (experimental) |
| mapa gerado durante o jogo | *Dynamic*, com o *Nav Mesh Bounds Volume* já cobrindo a área inteira. Crie os inimigos depois do evento *On Navigation Generation Finished* |
| mapa enorme | componente *Navigation Invoker* no inimigo, *Generate Navigation Only Around Navigation Invokers* e *Dynamic*: só há navmesh em volta deles, em um raio de 3000 e remoção a 5000 no exemplo da Epic |
| caixa, planta, corpo caído | desligue *Can Ever Affect Navigation* na colisão. Cada objeto que conta deixa o pedaço mais caro |

**World Partition** (a página marca como experimental): ligue *Is World Partitioned Navmesh* no `RecastNavMesh-Default`, rode `ai.nav.bNavmeshAllowPartitionedBuildingFromEditor 1` no console e use *Build → Build Paths*. O navmesh vira atores `NavDataChunk`, carregados junto com o mapa. Inimigo longe do jogador fica sem chão verde: ponha para dormir quem está fora da área carregada.

## Multidão

| | *Detour Crowd* | *RVO* |
|---|---|---|
| Onde liga | classe mãe `ADetourCrowdAIController` | *Use RVOAvoidance* no *Character Movement* |
| Respeita o navmesh | sim | não: empurra gente para fora do verde |
| Limite | *Max Agents*, em *Project Settings → Crowd Manager* | sem limite fixo |

A documentação manda escolher um dos dois, e nunca os dois. Com mais inimigos que *Max Agents*, suba o número ou ponha para dormir os que estão longe: os que sobram andam sem desviar.

- `ControladorPerseguidor` espalha os pedidos: com 100 agentes atrás do mesmo jogador, no máximo 7 caminhos no mesmo quadro a 60 FPS, contra 100 sem a defasagem (medido no teste).
- `MoveTo` calcula o caminho na hora, dentro da chamada. É por isso que cem pedidos no mesmo quadro engasgam.

## Conferir no editor

- `show Navigation` no console, ou `P` no editor: o verde para a 50 cm das paredes, cobre as rampas de até 45° e não sobe na mesa.
- `EnableGDT` no console abre o Gameplay Debugger, também no teclado em que a tecla `'` não funciona. O `0` do teclado numérico mostra o navmesh em volta do agente selecionado.
- `ai.debug.DrawPaths 1` desenha os caminhos. Com a multidão, `ai.crowd.DebugSelectedActors 1` mostra o desvio do agente selecionado.
- Mande 50 inimigos para o mesmo ponto, com `Grupo` em 50. Em alguns segundos, todos estão em `Chegou`, em um círculo de uns 4 m, e ninguém anda.
- Ponha o alvo em um telhado sem acesso: `SemAcesso`, e um caminho por segundo.

## Só na Unreal

- **`MoveTo` em todo Tick:** cada chamada cancela a anterior e calcula outro caminho. Com vinte inimigos, o quadro engasga.
- **Caminho parcial parece sucesso.** Por padrão a engine aceita ir até o ponto mais próximo e termina sem erro. `HasPartialPath()` só responde enquanto o caminho existe: depois que ele acaba, o valor se perde. O controlador guarda em `bParcial`.
- **O centro da cápsula não é o chão.** Medir a chegada com `GetActorLocation()` soma quase 1 m de altura. Use `GetNavAgentLocation()`.
- **A chegada é medida em linha reta.** Um alvo do outro lado de uma parede fina conta como chegada. Antes de atacar, confira com `LineOfSightTo`.
- **O degrau não muda.** Mudou *Agent Max Step Height* no lugar antigo? O valor que vale está em *Nav Mesh Resolution Params*.
- **Funciona no editor e não no jogo empacotado:** o navmesh estático precisa estar assado e salvo com a fase. Rode *Build Paths* e salve antes de empacotar.

Fontes, abertas em 30/12/2026: [navegação básica](https://dev.epicgames.com/documentation/en-us/unreal-engine/basic-navigation-in-unreal-engine), [modificar o navmesh](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-how-to-modify-the-navigation-mesh-in-unreal-engine), [acelerar a geração](https://dev.epicgames.com/documentation/en-us/unreal-engine/optimizing-navigation-mesh-generation-speed-in-unreal-engine), [invokers](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-navigation-invokers-in-unreal-engine), [desvio](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-avoidance-with-the-navigation-system-in-unreal-engine), [World Partition](https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partitioned-navigation-mesh), [links automáticos](https://dev.epicgames.com/documentation/en-us/unreal-engine/automatic-navigation-link-generation), [ARecastNavMesh](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/NavigationSystem/ARecastNavMesh) (campos obsoletos), [variáveis de console](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-console-variables-reference) e [comandos](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-console-commands-reference). O que está em *Só na Unreal* sobre caminho na hora, altura da cápsula e empacotamento é prática da área.
