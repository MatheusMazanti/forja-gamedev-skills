// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.NoPassado.
#include "Misc/AutomationTest.h"
#include "LinhaDoTempo.h"

#if WITH_DEV_AUTOMATION_TESTS
namespace
{
    constexpr auto SinaisDaLinha = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;

    struct FTela { double MaiorPasso = 0.; int32 Trancos = 0; };

    /** Um barco a 800 cm/s, com o servidor a 30 por segundo e a tela a 60. Devolve o maior passo entre dois quadros e quantos passam de 20 cm. */
    FTela Assistir(bool bInterpola, double Perda, double Atraso, double Segundos = 60., double Repouso = 0.)
    {
        struct FCarta { double Chega; FInstante I; };
        const FRandomStream Sorte(5); TArray<FCarta> Correio; FLinhaDoTempo Linha; FTela Tela; FInstante Ultima;
        double Antes = 0.; int32 Tique = 0;
        for (int32 Quadro = 0; Quadro < FMath::RoundToInt(Segundos * 60.); Quadro++)
        {
            const double Agora = Quadro / 60., Relogio = Agora - 0.05; // o relógio do cliente vem atrasado de meio ping
            for (; Tique / 30. <= Agora; Tique++)
            {
                const double T = Tique / 30.;
                if (T > 0. && T <= Repouso) { continue; } // parado, o servidor não manda nada
                if (Sorte.GetFraction() < Perda && Tique > 0) { continue; }
                Correio.Add({T + 0.04 + 0.02 * Sorte.GetFraction(), {T, FVector(800. * FMath::Max(0., T - Repouso), 0., 0.)}});
            }
            while (!Correio.IsEmpty() && Correio[0].Chega <= Agora) { Linha.Anotar(Correio[0].I); if (Correio[0].I.Quando >= Ultima.Quando) { Ultima = Correio[0].I; } Correio.RemoveAt(0); }
            if (Linha.Vazia()) { continue; }
            const double Onde = bInterpola ? Linha.Em(Relogio - Atraso).Onde.X : Ultima.Onde.X;
            const double Passo = FMath::Abs(Onde - Antes); Antes = Onde;
            if (Agora > 1.) { Tela.MaiorPasso = FMath::Max(Tela.MaiorPasso, Passo); Tela.Trancos += Passo > 20. ? 1 : 0; }
        }
        return Tela;
    }
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FLinhaDoTempoTeste, "Forja.NoPassado.Linha", SinaisDaLinha)
bool FLinhaDoTempoTeste::RunTest(const FString& Parameters)
{
    FLinhaDoTempo L;
    L.Anotar({10., FVector(0., 0., 0.), 359.}); L.Anotar({10.1, FVector(100., 0., 0.), 1.});
    TestNearlyEqual(TEXT("no meio do tempo, no meio do caminho"), L.Em(10.05).Onde.X, 50., 0.01);
    TestNearlyEqual(TEXT("o giro vai pelo lado curto"), L.Em(10.05).Giro, 360., 0.01);
    TestNearlyEqual(TEXT("depois da última notícia, ele espera"), L.Em(11.).Onde.X, 100., 0.01);
    TestNearlyEqual(TEXT("antes da primeira, também"), L.Em(9.).Onde.X, 0., 0.01);
    L.Anotar({10.05, FVector(900., 0., 0.)});
    TestNearlyEqual(TEXT("notícia fora de ordem não puxa ninguém para trás"), L.Em(10.1).Onde.X, 100., 0.01);
    for (int32 i = 1; i <= 300; i++) { L.Anotar({10.1 + i / 30., FVector(100. + i, 0., 0.)}); }
    TestNearlyEqual(TEXT("meio segundo de passado continua lá"), L.Em(20.1 - 0.5).Onde.X, 385., 0.1);
    TestTrue(TEXT("e o mais velho foi embora"), L.Em(0.).Onde.X > 380.);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FInterpolarTeste, "Forja.NoPassado.Interpolar", SinaisDaLinha)
bool FInterpolarTeste::RunTest(const FString& Parameters)
{
    TestNearlyEqual(TEXT("com 100 ms de atraso, todo quadro anda 13,3 cm"), Assistir(true, 0., 0.1).MaiorPasso, 800. / 60., 0.1);
    TestNearlyEqual(TEXT("com 50 ms também, enquanto nada se perde"), Assistir(true, 0., 0.05).MaiorPasso, 800. / 60., 0.1);
    TestNearlyEqual(TEXT("sem interpolar, um quadro para e o outro pula 27 cm"), Assistir(false, 0., 0.1).MaiorPasso, 800. / 30., 0.1);
    const FTela Boa = Assistir(true, 0.05, 0.1, 600.), Curta = Assistir(true, 0.05, 0.05, 600.), Crua = Assistir(false, 0.05, 0.1, 600.);
    AddInfo(FString(TEXT("trancos em 10 minutos, com 5% de perda: ")) + FString::FromInt(Boa.Trancos) + TEXT(" com 100 ms, ") + FString::FromInt(Curta.Trancos) + TEXT(" com 50 ms, ") + FString::FromInt(Crua.Trancos) + TEXT(" sem interpolar"));
    TestTrue(TEXT("com 5% de perda, 100 ms seguram quase tudo"), Boa.Trancos * 5 < Curta.Trancos && Curta.Trancos * 5 < Crua.Trancos);
    TestNearlyEqual(TEXT("quem ficou 5 s parado arranca sem dar um salto"), Assistir(true, 0., 0.1, 10., 5.).MaiorPasso, 800. / 60., 0.1);
    return !HasAnyErrors();
}
#endif
