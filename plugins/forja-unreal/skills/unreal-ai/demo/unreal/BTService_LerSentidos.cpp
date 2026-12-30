// trecho: servico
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
// fim: servico
