// trecho: testes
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
// fim: testes
