// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.NoPassado.Tiro.
#include "Misc/AutomationTest.h"
#include "LinhaDoTempo.h"
#include "TiroNoPassado.h"
#include <limits>

#if WITH_DEV_AUTOMATION_TESTS
namespace
{
    constexpr auto SinaisDoTiroNoPassado = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;

    /** O alvo cruza a 600 cm/s, a 20 m. O atirador mira bem no meio do que vê, e o tiro chega ao servidor meio ping depois. */
    bool Acertou(double Ping, bool bVolta)
    {
        FLinhaDoTempo Linha; const double Tiro = 10. + Ping * 0.5, Viu = 10. - Ping * 0.5;
        for (double T = 9.; T <= Tiro + 1.e-9; T += 1. / 30.) { Linha.Anotar({T, FVector(2000., 600. * T, 0.)}); }
        const FVector Mira = Linha.Em(Viu).Onde, Alvo = Linha.Em(bVolta ? FTiroNoPassado().Instante(Viu, Tiro) : Tiro).Onde;
        const FVector De = Mira - FVector(2000., 0., 0.); FVector Ponto = FVector::ZeroVector;
        return FTiroNoPassado::Toca(De, De + FVector(10000., 0., 0.), Alvo, 34., 88., Ponto);
    }
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTiroNoPassadoTeste, "Forja.NoPassado.Tiro", SinaisDoTiroNoPassado)
bool FTiroNoPassadoTeste::RunTest(const FString& Parameters)
{
    for (const double Ping : {0.1, 0.2, 0.3}) { TestFalse(TEXT("sem voltar o alvo, o tiro certeiro erra com 100, 200 e 300 ms"), Acertou(Ping, false)); }
    TestTrue(TEXT("voltando o alvo, acerta com 100 ms"), Acertou(0.1, true));
    TestTrue(TEXT("e com 200 ms"), Acertou(0.2, true));
    TestFalse(TEXT("com 300 ms já passa do limite"), Acertou(0.3, true));

    const FTiroNoPassado R;
    TestNearlyEqual(TEXT("quem diz que viu 5 s atrás fica com 0,2 s"), R.Instante(5., 10.), 9.8);
    TestNearlyEqual(TEXT("quem diz que viu o futuro fica com agora"), R.Instante(12., 10.), 10.);
    TestNearlyEqual(TEXT("tempo que não é número fica no limite"), R.Instante(std::numeric_limits<double>::quiet_NaN(), 10.), 9.8);

    FVector P = FVector::ZeroVector; const FVector De(0., 0., 0.), Ate(1000., 0., 0.);
    TestTrue(TEXT("no meio do corpo"), FTiroNoPassado::Toca(De, Ate, FVector(500., 0., 0.), 34., 88., P));
    TestNearlyEqual(TEXT("entra pela frente da cápsula"), P.X, 466., 0.01);
    TestTrue(TEXT("de raspão, a 33 cm do eixo"), FTiroNoPassado::Toca(De, Ate, FVector(500., 33., 0.), 34., 88., P));
    TestFalse(TEXT("a 35 cm do eixo, passa"), FTiroNoPassado::Toca(De, Ate, FVector(500., 35., 0.), 34., 88., P));
    TestTrue(TEXT("no alto da cabeça, 87 cm acima do centro"), FTiroNoPassado::Toca(De, Ate, FVector(500., 0., -87.), 34., 88., P));
    TestFalse(TEXT("acima da cabeça, passa"), FTiroNoPassado::Toca(De, Ate, FVector(500., 0., -89.), 34., 88., P));
    TestFalse(TEXT("quem está atrás do atirador não leva"), FTiroNoPassado::Toca(De, Ate, FVector(-100., 0., 0.), 34., 88., P));
    TestFalse(TEXT("quem está depois da parede não leva"), FTiroNoPassado::Toca(De, FVector(400., 0., 0.), FVector(500., 0., 0.), 34., 88., P));
    return !HasAnyErrors();
}
#endif
