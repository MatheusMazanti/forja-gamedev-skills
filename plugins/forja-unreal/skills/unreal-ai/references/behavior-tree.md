# Behavior Tree em C++

**Prova:** compila; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9. Precisa dos arquivos de [base.md](base.md).

Copie os quatro arquivos para `Source/<SeuJogo>/`. Os módulos do `Build.cs` são os da base.

## Serviço: do controlador para o Blackboard

```cpp demo/unreal/BTService_LerSentidos.h#servico-cabecalho
#pragma once
#include "CoreMinimal.h"
#include "BehaviorTree/BTService.h"
#include "BTService_LerSentidos.generated.h"

/** Copia o que o ControladorComSentidos sabe para o Blackboard. Ponha no Selector da raiz. */
UCLASS()
class UBTService_LerSentidos : public UBTService
{
    GENERATED_BODY()
public:
    UBTService_LerSentidos();
    virtual void InitializeFromAsset(UBehaviorTree& Asset) override;

    UPROPERTY(EditAnywhere, Category = "Chaves") FBlackboardKeySelector Conhecimento;
    UPROPERTY(EditAnywhere, Category = "Chaves") FBlackboardKeySelector Alvo;
    UPROPERTY(EditAnywhere, Category = "Chaves") FBlackboardKeySelector Lugar;
    UPROPERTY(EditAnywhere, Category = "Chaves") FBlackboardKeySelector NoAlcance;

protected:
    virtual void TickNode(UBehaviorTreeComponent& Arvore, uint8* Memoria, float Dt) override;
};
```

```cpp demo/unreal/BTService_LerSentidos.cpp#servico
#include "BTService_LerSentidos.h"
#include "BehaviorTree/BlackboardComponent.h"
#include "BehaviorTree/BlackboardData.h"
#include "ControladorComSentidos.h"
#include "GameFramework/Actor.h"

UBTService_LerSentidos::UBTService_LerSentidos()
{
    NodeName = TEXT("Ler sentidos");
    INIT_SERVICE_NODE_NOTIFY_FLAGS(); // sem isto, TickNode não é chamado
    Interval = 0.1f;
    RandomDeviation = 0.02f;
    // O filtro faz a lista do editor mostrar só chaves do tipo certo; o nome já vem escolhido.
    Conhecimento.AddEnumFilter(this, GET_MEMBER_NAME_CHECKED(UBTService_LerSentidos, Conhecimento), StaticEnum<EConhecimentoDoAlvo>());
    Alvo.AddObjectFilter(this, GET_MEMBER_NAME_CHECKED(UBTService_LerSentidos, Alvo), AActor::StaticClass());
    Lugar.AddVectorFilter(this, GET_MEMBER_NAME_CHECKED(UBTService_LerSentidos, Lugar));
    NoAlcance.AddBoolFilter(this, GET_MEMBER_NAME_CHECKED(UBTService_LerSentidos, NoAlcance));
    Conhecimento.SelectedKeyName = TEXT("Conhecimento");
    Alvo.SelectedKeyName = TEXT("Alvo");
    Lugar.SelectedKeyName = TEXT("Lugar");
    NoAlcance.SelectedKeyName = TEXT("NoAlcance");
}

void UBTService_LerSentidos::InitializeFromAsset(UBehaviorTree& Asset)
{
    Super::InitializeFromAsset(Asset);
    const UBlackboardData* Quadro = GetBlackboardAsset();
    if (!Quadro) { return; }
    for (FBlackboardKeySelector* Chave : {&Conhecimento, &Alvo, &Lugar, &NoAlcance}) { Chave->ResolveSelectedKey(*Quadro); }
}

void UBTService_LerSentidos::TickNode(UBehaviorTreeComponent& Arvore, uint8* Memoria, float Dt)
{
    Super::TickNode(Arvore, Memoria, Dt);
    const AControladorComSentidos* Mente = Cast<AControladorComSentidos>(Arvore.GetAIOwner());
    UBlackboardComponent* Quadro = Arvore.GetBlackboardComponent();
    if (!Mente || !Quadro) { return; }
    // Este objeto é um só para todos os inimigos com a mesma árvore: não guarde nada em membro aqui.
    Quadro->SetValueAsEnum(Conhecimento.SelectedKeyName, static_cast<uint8>(Mente->Conhecimento));
    Quadro->SetValueAsObject(Alvo.SelectedKeyName, Mente->Alvo);
    Quadro->SetValueAsVector(Lugar.SelectedKeyName, Mente->Lugar);
    Quadro->SetValueAsBool(NoAlcance.SelectedKeyName, Mente->bNoAlcance);
}
```

## Tarefa: golpear

Uma tarefa que demora devolve `InProgress`, confere no `Tick` e termina com `FinishLatentTask`. `OnTaskFinished` roda também quando a árvore interrompe, e é o único lugar seguro para desfazer.

```cpp demo/unreal/BTTask_Golpear.h#tarefa-cabecalho
#pragma once
#include "CoreMinimal.h"
#include "BehaviorTree/BTTaskNode.h"
#include "BTTask_Golpear.generated.h"

/** Bate em quem está na chave Alvo e termina quando o descanso acaba. */
UCLASS()
class UBTTask_Golpear : public UBTTaskNode
{
    GENERATED_BODY()
public:
    UBTTask_Golpear();
    virtual void InitializeFromAsset(UBehaviorTree& Asset) override;
    virtual EBTNodeResult::Type ExecuteTask(UBehaviorTreeComponent& Arvore, uint8* Memoria) override;

    UPROPERTY(EditAnywhere, Category = "Chaves") FBlackboardKeySelector Alvo;

protected:
    virtual void TickTask(UBehaviorTreeComponent& Arvore, uint8* Memoria, float Dt) override;
    virtual void OnTaskFinished(UBehaviorTreeComponent& Arvore, uint8* Memoria, EBTNodeResult::Type Resultado) override;
};
```

```cpp demo/unreal/BTTask_Golpear.cpp#tarefa
#include "BTTask_Golpear.h"
#include "AIController.h"
#include "BehaviorTree/BlackboardComponent.h"
#include "BehaviorTree/BlackboardData.h"
#include "ComponenteDeGolpe.h"
#include "GameFramework/Pawn.h"

namespace BatendoNaArvore
{
    static UComponenteDeGolpe* Golpe(const UBehaviorTreeComponent& Arvore)
    {
        const AAIController* Mente = Arvore.GetAIOwner();
        const APawn* Corpo = Mente ? Mente->GetPawn() : nullptr;
        return Corpo ? Corpo->FindComponentByClass<UComponenteDeGolpe>() : nullptr;
    }
}

UBTTask_Golpear::UBTTask_Golpear()
{
    NodeName = TEXT("Golpear");
    INIT_TASK_NODE_NOTIFY_FLAGS(); // sem isto, TickTask e OnTaskFinished não são chamados, e a árvore trava aqui
    Alvo.AddObjectFilter(this, GET_MEMBER_NAME_CHECKED(UBTTask_Golpear, Alvo), AActor::StaticClass());
    Alvo.SelectedKeyName = TEXT("Alvo");
}

void UBTTask_Golpear::InitializeFromAsset(UBehaviorTree& Asset)
{
    Super::InitializeFromAsset(Asset);
    if (const UBlackboardData* Quadro = GetBlackboardAsset()) { Alvo.ResolveSelectedKey(*Quadro); }
}

EBTNodeResult::Type UBTTask_Golpear::ExecuteTask(UBehaviorTreeComponent& Arvore, uint8* Memoria)
{
    UComponenteDeGolpe* Golpe = BatendoNaArvore::Golpe(Arvore);
    const UBlackboardComponent* Quadro = Arvore.GetBlackboardComponent();
    if (!Golpe || !Quadro) { return EBTNodeResult::Failed; }
    Arvore.GetAIOwner()->StopMovement();
    return Golpe->Comecar(Cast<AActor>(Quadro->GetValueAsObject(Alvo.SelectedKeyName))) ? EBTNodeResult::InProgress : EBTNodeResult::Failed;
}

void UBTTask_Golpear::TickTask(UBehaviorTreeComponent& Arvore, uint8* Memoria, float Dt)
{
    const UComponenteDeGolpe* Golpe = BatendoNaArvore::Golpe(Arvore);
    if (!Golpe || !Golpe->Batendo()) { FinishLatentTask(Arvore, EBTNodeResult::Succeeded); }
}

/** Roda no fim e também quando a árvore interrompe a tarefa. Se há uma vez do grupo, solte-a aqui. */
void UBTTask_Golpear::OnTaskFinished(UBehaviorTreeComponent& Arvore, uint8* Memoria, EBTNodeResult::Type Resultado)
{
    if (UComponenteDeGolpe* Golpe = BatendoNaArvore::Golpe(Arvore)) { Golpe->Cancelar(); }
    Super::OnTaskFinished(Arvore, Memoria, Resultado);
}
```

## Os assets

Em *Content Drawer → Add → Artificial Intelligence*, crie um *Blackboard* com estas chaves, com o nome exato:

| Chave | Tipo |
|---|---|
| `Conhecimento` | *Enum*, com *Enum Type* `EConhecimentoDoAlvo` |
| `Alvo` | *Object*, com *Base Class* `Actor` |
| `Lugar` | *Vector* |
| `NoAlcance` | *Bool* |
| `Ronda` | *Vector* |

Crie a *Behavior Tree*, escolha esse *Blackboard* e monte:

```text
Selector                         serviço: Ler sentidos
├─ Golpear                       decorator Blackboard: NoAlcance is set    Observer Aborts: Lower Priority
├─ Move To (Lugar)               decorator Blackboard: Conhecimento = Certeza   Aborts: Both
├─ Sequence: conferir            decorator Blackboard: Conhecimento = Suspeita  Aborts: Both
│   ├─ Move To (Lugar)
│   └─ Wait 3 s
├─ Sequence: ronda               decorator Blackboard: Conhecimento = Nada      Aborts: Self
│   ├─ Run EQS Query → Ronda     a consulta está em posicao.md
│   ├─ Move To (Ronda)
│   └─ Wait 2 s
└─ Wait 0,3 s                    o Move To falhou: espera e tenta de novo
```

- **A ordem é a prioridade.** A árvore lê da esquerda para a direita, e o ramo mais importante fica primeiro.
- **A ronda também tem condição.** O *Selector* passa para o próximo filho quando um falha. Sem o decorator, um `Move To` sem caminho até o jogador manda o guarda passear.
- **`Lower Priority` no golpe, e não `Both`.** Com `Both`, sair do alcance durante o aviso cancela o golpe, e o jogador aprende a dançar na borda.
- **`Move To` com *Observe Blackboard Value*** ligado, para seguir a chave `Lugar` enquanto ela muda. *Acceptable Radius* em 60.
- **A velocidade não está na árvore:** o controlador já troca *Max Walk Speed* entre `Andar` e `Correr`, conforme a certeza.
- Preencha *Arvore* no Blueprint do controlador. Ele chama `RunBehaviorTree` ao assumir o corpo.

## Guardar algo por inimigo dentro do nó

Quase nunca é preciso: o corpo e o controlador já são de cada um. Quando for, a memória do nó é o lugar:

```cpp
struct FMemoriaDaTarefa { float Comecou = 0.f; };
virtual uint16 GetInstanceMemorySize() const override { return sizeof(FMemoriaDaTarefa); }
// em ExecuteTask e TickTask:
FMemoriaDaTarefa* Minha = CastInstanceNodeMemory<FMemoriaDaTarefa>(NodeMemory);
```

Se a estrutura tem `TArray` ou outro tipo com construtor, sobrescreva também `InitializeMemory` e `CleanupMemory`, chamando `InitializeNodeMemory` e `CleanupNodeMemory`.

## Conferir no editor

- Abra a árvore com o jogo rodando e escolha o inimigo na barra: o ramo ativo fica destacado, e os valores do *Blackboard* aparecem ao lado.
- `EnableGDT` e `2` no teclado numérico mostram o mesmo em cima do inimigo.
- Entre no alcance e saia durante o aviso: a tarefa ativa segue *Golpear* até o fim do descanso.

## O que costuma travar

| Sintoma | Causa |
|---|---|
| fica para sempre em uma tarefa sua | devolveu `InProgress` e ninguém chamou `FinishLatentTask`, ou falta `INIT_TASK_NODE_NOTIFY_FLAGS()` no construtor |
| o ramo não é interrompido | *Observer Aborts* em *None* |
| pisca entre dois ramos | a condição muda por causa do próprio ramo: `NoAlcance` com a distância exata do *Acceptable Radius*. Pare antes da borda |
| a chave não aparece na lista | o tipo não passa no filtro, ou a classe do *Object* não foi escolhida |
| `Move To` falha na hora | `Lugar` ainda em (0, 0, 0), ou fora do navmesh. O último `Wait` da árvore segura até dar certo |

Fontes, abertas em 30/12/2026: [visão geral](https://dev.epicgames.com/documentation/en-us/unreal-engine/behavior-tree-in-unreal-engine-overview), [tarefas](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-behavior-tree-node-reference-tasks), [decorators](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-behavior-tree-node-reference-decorators), [serviços](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-behavior-tree-node-reference-services), [UBTTaskNode](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/AIModule/UBTTaskNode), [UBTNode](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/AIModule/UBTNode) e [FBlackboardKeySelector](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/AIModule/FBlackboardKeySelector). A tabela do que trava é prática da área.
