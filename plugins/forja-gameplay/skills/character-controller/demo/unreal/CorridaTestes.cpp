// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.Corrida.
#include "Misc/AutomationTest.h"
#include "ContaDaCorrida.h"

#if WITH_DEV_AUTOMATION_TESTS
namespace
{
    constexpr auto SinaisDaCorrida = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;
    FVector Para(double Graus) { return FRotator(0., Graus, 0.).Vector() * 500.; }

    /** Segundos até a velocidade ir de uma à outra. */
    float Levar(FContaDaCorrida& C, FVector De, const FVector& Ate, float Hz)
    {
        int32 N = 0;
        for (; !(De == Ate) && N < 9999; N++) { De = C.Passo(De, Ate, 500., 1.f / Hz); }
        return N / Hz;
    }
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTemposDaCorridaTeste, "Forja.Corrida.Tempos", SinaisDaCorrida)
bool FTemposDaCorridaTeste::RunTest(const FString& Parameters)
{
    for (const float Hz : {30.f, 60.f, 240.f})
    {
        FContaDaCorrida C; const float Folga = 1.01f / Hz;
        TestNearlyEqual(TEXT("tempo de arrancada"), Levar(C, FVector::ZeroVector, Para(0.), Hz), 0.10f, Folga);
        TestNearlyEqual(TEXT("tempo de virada"), Levar(C, Para(0.), Para(180.), Hz), 0.08f, Folga);
        TestNearlyEqual(TEXT("tempo de parada"), Levar(C, Para(0.), FVector::ZeroVector, Hz), 0.08f, Folga);
        for (int32 Graus = 0; Graus <= 360; Graus += 5) { TestTrue(TEXT("virar para um lado qualquer demora mais que dar meia-volta"), Levar(C, Para(0.), Para(Graus), Hz) < 0.08f + Folga); }
    }
    FContaDaCorrida C; FVector V = Para(0.);
    for (int32 i = 0; i < 4; i++) { V = C.Passo(V, Para(180.), 500., 1.f / 240.f); } // virada interrompida no meio
    Levar(C, V, FVector::ZeroVector, 240.f);
    TestNearlyEqual(TEXT("arrancada depois de uma virada"), Levar(C, FVector::ZeroVector, Para(0.), 240.f), 0.10f, 0.005f);
    return !HasAnyErrors();
}
#endif
