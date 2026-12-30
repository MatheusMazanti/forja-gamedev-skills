// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.Rede.Porta.
#include "Misc/AutomationTest.h"
#include "PortaNoTempo.h"

#if WITH_DEV_AUTOMATION_TESTS
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPortaNoTempoTeste, "Forja.Rede.Porta", EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)
bool FPortaNoTempoTeste::RunTest(const FString& Parameters)
{
    const double D = 0.4; FPortaNoTempo P;
    TestEqual(TEXT("a porta da fase começa fechada"), P.Abertura(0., D), 0.);
    P.Virar(100., D);
    TestNearlyEqual(TEXT("no meio do tempo, no meio do caminho"), P.Abertura(100.2, D), 0.5);
    TestFalse(TEXT("no meio do caminho ela ainda se mexe"), P.Parou(100.2, D));
    TestEqual(TEXT("quem chega um minuto depois já a vê aberta"), P.Abertura(160., D), 1.);
    TestEqual(TEXT("quem está 80 ms atrasado espera, sem pulo"), P.Abertura(99.92, D), 0.);
    TestEqual(TEXT("sem o relógio do servidor, mostra o estado final"), P.Abertura(0., D), 1.);
    TestFalse(TEXT("e continua conferindo até o relógio chegar"), P.Parou(0., D));

    P.Virar(100.1, D); // fecha com um quarto do caminho andado
    TestFalse(TEXT("a segunda pessoa fechou"), P.bAberta);
    TestNearlyEqual(TEXT("a porta volta de onde estava"), P.Abertura(100.1, D), 0.25);
    TestNearlyEqual(TEXT("e leva só o tempo desse pedaço"), P.Abertura(100.2, D), 0.);
    double Antes = P.Abertura(200., D), MaiorPulo = 0.;
    for (int32 Quadro = 1; Quadro < 600; Quadro++) // cinco pessoas martelando a tecla, a 60 quadros por segundo
    {
        const double Agora = 200. + Quadro / 60.;
        if (Quadro % 7 == 0) { P.Virar(Agora, D); }
        const double Onde = P.Abertura(Agora, D);
        MaiorPulo = FMath::Max(MaiorPulo, FMath::Abs(Onde - Antes)); Antes = Onde;
    }
    TestTrue(TEXT("em nenhum quadro ela anda mais que um quadro de caminho"), MaiorPulo < 1. / 60. / D + 1.e-6);
    return !HasAnyErrors();
}
#endif
