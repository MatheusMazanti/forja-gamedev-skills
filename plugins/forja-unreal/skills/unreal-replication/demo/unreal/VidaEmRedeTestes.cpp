// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.Rede.Vida.
#include "Misc/AutomationTest.h"
#include "RegraDeVida.h"
#include <limits>

#if WITH_DEV_AUTOMATION_TESTS
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FVidaEmRedeTeste, "Forja.Rede.Vida", EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)
bool FVidaEmRedeTeste::RunTest(const FString& Parameters)
{
    const FRegraDeVida R; float Vida = 100.f; int32 Mortes = 0;
    for (int32 i = 0; i < 8; i++) { const float Antes = Vida; Vida = R.Ferir(Vida, 30.f, 10.); Mortes += FRegraDeVida::MorreuAgora(Antes, Vida) ? 1 : 0; }
    TestEqual(TEXT("oito golpes de 30 matam uma vez só"), Mortes, 1);
    TestEqual(TEXT("a vida para em zero"), Vida, 0.f);
    TestEqual(TEXT("curar não ressuscita"), R.Curar(0.f, 50.f), 0.f);
    TestEqual(TEXT("curar não passa do máximo"), R.Curar(90.f, 50.f), 100.f);
    TestEqual(TEXT("cura negativa não fere"), R.Curar(50.f, -20.f), 50.f);
    TestEqual(TEXT("dano negativo não cura"), R.Ferir(50.f, -20.f, 10.), 50.f);
    TestEqual(TEXT("dano que não é número não muda a vida"), R.Ferir(50.f, std::numeric_limits<float>::quiet_NaN(), 10.), 50.f);
    TestEqual(TEXT("com 1,9 s de vida ainda está protegido"), R.Ferir(100.f, 20.f, 1.9), 100.f);
    TestEqual(TEXT("com 2 s de vida já apanha"), R.Ferir(100.f, 20.f, 2.), 80.f);
    return !HasAnyErrors();
}
#endif
