# C++, Blueprint e testes

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9.

O exemplo é um componente de vida, em três camadas. Copie a divisão para qualquer sistema.

## 1. A conta, sem engine

```cpp demo/unreal/ContaDaVida.h#conta
#pragma once
#include "CoreMinimal.h"

/** Só a conta: nada daqui conhece ator, tela ou som. É por isso que dá para testar sem abrir fase nenhuma. */
struct FContaDaVida
{
    float Maxima = 100.f, Atual = 100.f;

    void Encher(float InMaxima) { Maxima = Atual = InMaxima; }
    bool EstaViva() const { return Atual > 0.f; }

    /** Devolve true só no golpe que matou: dois tiros no mesmo quadro não podem disparar duas mortes. */
    bool Ferir(float Dano)
    {
        if (Dano <= 0.f || !EstaViva()) { return false; }
        Atual = FMath::Max(0.f, Atual - Dano);
        return !EstaViva();
    }

    void Curar(float Quanto) { if (Quanto > 0.f && EstaViva()) { Atual = FMath::Min(Maxima, Atual + Quanto); } }
};
```

## 2. O componente, que liga a conta ao Blueprint

```cpp demo/unreal/VidaDoAtor.h#cabecalho
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "ContaDaVida.h"
#include "VidaDoAtor.generated.h" // sempre o último

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FVidaMudou, float, Fracao);
DECLARE_DYNAMIC_MULTICAST_DELEGATE(FVidaAcabou);

UCLASS(ClassGroup = (Jogo), meta = (BlueprintSpawnableComponent))
class UVidaDoAtor : public UActorComponent
{
    GENERATED_BODY()
public:
    /** O designer muda no Blueprint, e nunca em uma instância solta na fase. */
    UPROPERTY(EditDefaultsOnly, Category = "Vida", meta = (ClampMin = "1")) float Maxima = 100.f;

    // O C++ avisa. Quem toca som, treme a tela e some com o corpo é o Blueprint.
    UPROPERTY(BlueprintAssignable, Category = "Vida") FVidaMudou AoMudar;
    UPROPERTY(BlueprintAssignable, Category = "Vida") FVidaAcabou AoMorrer;

    UFUNCTION(BlueprintCallable, Category = "Vida") void Ferir(float Dano);
    UFUNCTION(BlueprintCallable, Category = "Vida") void Curar(float Quanto);

protected:
    virtual void BeginPlay() override;

private:
    FContaDaVida Conta;
};
```

```cpp demo/unreal/VidaDoAtor.cpp#corpo
#include "VidaDoAtor.h"

void UVidaDoAtor::BeginPlay()
{
    Super::BeginPlay();
    Conta.Encher(Maxima); // aqui, e não no construtor: lá o valor do Blueprint ainda não chegou
}

void UVidaDoAtor::Ferir(float Dano)
{
    const bool bMorreu = Conta.Ferir(Dano);
    AoMudar.Broadcast(Conta.Atual / Conta.Maxima);
    if (bMorreu) { AoMorrer.Broadcast(); }
}

void UVidaDoAtor::Curar(float Quanto)
{
    Conta.Curar(Quanto);
    AoMudar.Broadcast(Conta.Atual / Conta.Maxima);
}
```

## 3. O teste

```cpp demo/unreal/ContaDaVidaTestes.cpp#testes
#include "Misc/AutomationTest.h"
#include "ContaDaVida.h"

#if WITH_DEV_AUTOMATION_TESTS
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FContaDaVidaTeste, "Forja.Vida.Conta", EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)
bool FContaDaVidaTeste::RunTest(const FString& Parameters)
{
    FContaDaVida V; V.Encher(100.f);
    TestFalse(TEXT("um golpe fraco não mata"), V.Ferir(60.f));
    TestTrue(TEXT("o golpe que zera a vida avisa a morte"), V.Ferir(60.f));
    TestFalse(TEXT("morreu duas vezes"), V.Ferir(60.f));
    TestEqual(TEXT("a vida não fica negativa"), V.Atual, 0.f);
    V.Curar(50.f);
    TestFalse(TEXT("a poção ressuscitou o morto"), V.EstaViva());

    V.Encher(100.f);
    V.Ferir(10.f); V.Ferir(-50.f);
    TestEqual(TEXT("dano negativo não cura"), V.Atual, 90.f);
    V.Curar(500.f);
    TestEqual(TEXT("a cura não passa do máximo"), V.Atual, 100.f);
    return !HasAnyErrors();
}
#endif
```

O nome, `Forja.Vida.Conta`, é uma árvore: `Automation RunTest Forja.Vida` roda tudo que está abaixo. Troque `Forja` pelo nome do seu jogo. Fica no próprio módulo, em `Private/Tests/`.

## O que fica no Blueprint

| Em C++ | No Blueprint |
|---|---|
| regra, dado, save, rede | valores, montagem do ator, som, partícula, animação |
| o que roda todo quadro ou em laço | o que roda quando algo acontece |
| o que precisa de teste e de *diff* | o que o designer muda vinte vezes por dia |

| Especificador | Para |
|---|---|
| `EditDefaultsOnly` | ajuste do tipo, no Blueprint filho |
| `EditAnywhere` | ajuste que muda em cada cópia posta na fase |
| `BlueprintReadOnly` | mostrar um estado, sem deixar mudar |
| `BlueprintAssignable` | evento que o Blueprint escuta |
| `BlueprintCallable`, `BlueprintPure` | ação; consulta sem efeito |
| `BlueprintImplementableEvent` | o C++ chama, o Blueprint faz |
| `BlueprintNativeEvent` | o mesmo, com um padrão em `Funcao_Implementation` |

Classe Blueprint herda de classe C++, nunca o contrário. Se o C++ precisa de um Blueprint, ele recebe um `TSubclassOf<>` ou um `TSoftClassPtr<>` preenchido no editor. Não escreva caminho de asset no código.

## Qual teste

| O que testar | Com o quê |
|---|---|
| conta e regra | `IMPLEMENT_SIMPLE_AUTOMATION_TEST`, como acima |
| a mesma conta com muitas entradas | `IMPLEMENT_COMPLEX_AUTOMATION_TEST` e `GetTests` |
| o que leva mais de um quadro | *latent command*, ou CQTest |
| um ator em uma fase | *Functional Test*: um `AFunctionalTest` em um mapa só de testes |
| C++ sem engine nenhuma, em milissegundos | *Low-Level Tests* |
| o jogo inteiro, com várias máquinas | Gauntlet |

`EAutomationTestFlags` diz onde o teste roda: um de contexto (`EditorContext`, `ClientContext`) e um de filtro. `ProductFilter` é o do jogo, `EngineFilter` o da engine, e `SmokeFilter` só serve para o que termina em menos de 1 s. A janela *Tools > Session Frontend > Automation* esconde os filtros desligados.

## Ler o resultado

O comando está em [comandos.md](comandos.md). `-ReportExportPath` cria `index.json` e uma página HTML, que só abre por um servidor web local. O script lê o primeiro:

```bash
python3 <skill>/scripts/conferir_unreal.py testes Relatorio --minimo 5
```

- `state` de cada teste é `Success`, `Fail`, `NotRun`, `InProcess` ou `Skipped`. `NotRun` e `InProcess` querem dizer que a engine caiu no meio: olhe o último teste do log.
- Sem o JSON, o log diz o mesmo: `Test Completed. Result={...}` por teste, e `**** TEST COMPLETE. EXIT CODE: 0 ****` no fim. O script aceita o `.log`.
- **"0 testes"** quase sempre é nome errado no `RunTest`, plugin de teste desligado, ou `#if WITH_DEV_AUTOMATION_TESTS` em uma build `Shipping`.
- `EXIT CODE: 0` com zero testes acontece. Por isso o `--minimo`.

Fontes, abertas em 30/12/2026: [testes em C++](https://dev.epicgames.com/documentation/en-us/unreal-engine/write-cplusplus-tests-in-unreal-engine), [rodar](https://dev.epicgames.com/documentation/en-us/unreal-engine/run-automation-tests-in-unreal-engine), [ler o relatório](https://dev.epicgames.com/documentation/en-us/unreal-engine/review-test-results-in-unreal-engine), [tipos de teste](https://dev.epicgames.com/documentation/en-us/unreal-engine/automation-test-framework-in-unreal-engine), [`EAutomationState`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/AutomationTest/EAutomationState) e [especificadores](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-uproperties). O nome dos campos do JSON vem de [`FAutomatedTestPassResults`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Developer/AutomationController/FAutomatedTestPassResults).
