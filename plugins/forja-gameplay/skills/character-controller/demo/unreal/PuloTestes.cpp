// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.Pulo.
#include "Misc/AutomationTest.h"
#include "ContaDoPulo.h"

#if WITH_DEV_AUTOMATION_TESTS
namespace
{
    constexpr auto SinaisDoPulo = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;

    /** O mesmo que a engine faz no ar: move pela média das velocidades de antes e depois. Devolve a altura máxima e o tempo no ar. */
    void Saltar(const FContaDoPulo& C, float Dt, float& Topo, float& NoAr)
    {
        float V = C.VelocidadeDoPulo(), Z = 0.f; Topo = NoAr = 0.f;
        do { const float Antes = V; V -= C.GravidadeDe(V) * Dt; Z += (Antes + V) * 0.5f * Dt; Topo = FMath::Max(Topo, Z); NoAr += Dt; } while (Z > 0.f);
    }
    /** Conta quantos pulos saem, passo a passo, para um botão apertado em t = Aperto e um chão que some em t = Some e volta em t = Volta. */
    int32 Pulos(float Aperto, float Some, float Volta, float Dt = 1.f / 60.f)
    {
        FContaDoPulo C; int32 N = 0; bool bApertou = false;
        for (float T = 0.f; T < 1.f; T += Dt)
        {
            if (!bApertou && T >= Aperto) { C.Apertar(); bApertou = true; }
            N += C.Passo(T < Some || T >= Volta, Dt) ? 1 : 0;
        }
        return N;
    }
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FAlturaDoPuloTeste, "Forja.Pulo.Altura", SinaisDoPulo)
bool FAlturaDoPuloTeste::RunTest(const FString& Parameters)
{
    for (const float Hz : {30.f, 60.f, 240.f})
    {
        float Topo, NoAr; Saltar(FContaDoPulo(), 1.f / Hz, Topo, NoAr);
        TestNearlyEqual(TEXT("o pulo tem a altura pedida em qualquer taxa"), Topo, 220.f, 220.f * 0.02f);
        TestNearlyEqual(TEXT("subir e cair levam 0,64 s"), NoAr, 0.64f, 1.5f / Hz);
    }
    const FContaDoPulo C;
    TestNearlyEqual(TEXT("soltar cedo dá o pulo mínimo"), C.VelocidadeAoSoltar() * C.VelocidadeAoSoltar() / (2.f * C.GravidadeDe(1.f)), 70.f, 0.01f);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FAjudasDoPuloTeste, "Forja.Pulo.Ajudas", SinaisDoPulo)
bool FAjudasDoPuloTeste::RunTest(const FString& Parameters)
{
    TestEqual(TEXT("apertar no chão pula uma vez"), Pulos(0.2f, 0.25f, 0.9f), 1);
    TestEqual(TEXT("0,07 s depois da borda ainda pula"), Pulos(0.37f, 0.30f, 9.f), 1);
    TestEqual(TEXT("0,14 s depois da borda não pula"), Pulos(0.44f, 0.30f, 9.f), 0);
    TestEqual(TEXT("apertar 0,08 s antes de pousar pula ao pousar"), Pulos(0.42f, 0.10f, 0.50f), 1);
    TestEqual(TEXT("apertar 0,20 s antes de pousar não pula"), Pulos(0.30f, 0.10f, 0.50f), 0);

    FContaDoPulo C; C.Apertar();
    TestTrue(TEXT("o primeiro aperto pula"), C.Passo(true, 1.f / 60.f));
    C.Apertar();
    TestFalse(TEXT("apertar de novo no ar deu pulo duplo"), C.Passo(false, 1.f / 60.f));
    return !HasAnyErrors();
}
#endif
