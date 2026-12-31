// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.Impacto.
// Os números são os da tabela medida em scripts/impacto.mjs, com 1 unidade = 100 cm.
#include "Misc/AutomationTest.h"
#include "ContasDoImpacto.h"

#if WITH_DEV_AUTOMATION_TESTS
namespace
{
    constexpr auto SinaisDoImpacto = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;

    struct FMedida { double Treme = 0., Gira = 0., Seguro = 0., Baixo = 1., Volume = 0., AosMeio = 1.; bool bParou = false; };

    /** Joga 1 s com um golpe no primeiro quadro. A escala escrita em um quadro só vale no seguinte, como na engine. */
    FMedida Golpear(int32 Nivel, float Forca = 1.f, int32 Fps = 60, bool bAntesDoTick = false)
    {
        FEscalaDoTempo Tempo; FTremorPorTrauma Tremor; Tremor.Forca = Forca; FMolaDeImpacto Mola; const FNivelDeImpacto N = FNivelDeImpacto::De(Nivel);
        const float Dt = 1.f / Fps; float Escala = 1.f; double Jogo = 0.; FMedida R;
        for (int32 q = 1; q <= Fps; q++)
        {
            Jogo += Dt * Escala; // o DeltaTime do quadro já saiu com a escala anterior
            for (const bool bAntes : {true, false})
            {
                if (q == 1 && bAntes == bAntesDoTick) { if (N.Pausa > 0.f) { Tempo.Golpear(N.Pausa, q); Escala = Tempo.Passo(0.f, q); } Tremor.Bater(N.Trauma); Mola.Chutar(N.Chute); }
                if (bAntes) { Escala = Tempo.Passo(Dt, q); }
            }
            const FVector S = Tremor.Passo(Dt), E = Mola.Passo(Dt);
            R.Treme = FMath::Max(R.Treme, FMath::Abs(S.X)); R.Gira = FMath::Max(R.Gira, FMath::Abs(S.Z));
            R.Baixo = FMath::Min(R.Baixo, E.Z); R.Volume = FMath::Max(R.Volume, FMath::Abs(E.X * E.Y * E.Z - 1.));
            if (q == Fps / 2 + 1) { R.AosMeio = S.X; }
        }
        R.Seguro = 1. - Jogo; R.bParou = Mola.Parada();
        return R;
    }
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTabelaDoImpactoTeste, "Forja.Impacto.Tabela", SinaisDoImpacto)
bool FTabelaDoImpactoTeste::RunTest(const FString& Parameters)
{
    const double Treme[] = {0.14, 1.9, 11.8}, Seguro[] = {0., 0.063, 0.127}, Baixo[] = {0.939, 0.848, 0.727};
    for (int32 Nivel = 0; Nivel < 3; Nivel++)
    {
        for (const bool bAntes : {false, true})
        {
            const FMedida R = Golpear(Nivel, 1.f, 60, bAntes);
            TestNearlyEqual(TEXT("maior tremor, em cm"), R.Treme, Treme[Nivel], Treme[Nivel] * 0.1);
            TestNearlyEqual(TEXT("segundos que o jogo segurou"), R.Seguro, Seguro[Nivel], 0.002);
            TestNearlyEqual(TEXT("altura mínima do alvo"), R.Baixo, Baixo[Nivel], 0.005);
            TestNearlyEqual(TEXT("meio segundo depois do golpe, a câmera ainda treme"), R.AosMeio, 0., 1.e-9);
            TestTrue(TEXT("o alvo mudou de volume"), R.Volume < 1.e-9);
        }
    }
    for (const int32 Fps : {30, 60, 144}) { TestNearlyEqual(TEXT("a pausa depende da taxa de quadros"), Golpear(2, 1.f, Fps).Seguro, 0.12, 1.1 / Fps); }
    const FMedida Sem = Golpear(2, 0.f);
    TestNearlyEqual(TEXT("com a opção em 0, a câmera tremeu"), Sem.Treme + Sem.Gira, 0., 1.e-9);
    TestTrue(TEXT("com a opção em 0, o alvo deixou de reagir"), Sem.Baixo < 0.75);
    TestTrue(TEXT("1 s depois do golpe, a mola não parou"), Golpear(2).bParou);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FEscalaDoTempoTeste, "Forja.Impacto.Tempo", SinaisDoImpacto)
bool FEscalaDoTempoTeste::RunTest(const FString& Parameters)
{
    FEscalaDoTempo E; int32 Lentos = 0; uint64 Q = 1;
    for (; Q <= 120; Q++) { if (Q == 1 || Q == 3) { E.Golpear(0.08f, Q); } Lentos += E.Passo(1.f / 60.f, Q) < 1.f ? 1 : 0; }
    TestTrue(TEXT("as pausas de dois golpes seguidos somaram"), Lentos >= 6 && Lentos <= 8);
    E.Golpear(5.f, Q); Lentos = 0;
    while (E.Passo(1.f / 60.f, ++Q) < 1.f && Lentos < 999) { Lentos++; }
    TestTrue(TEXT("uma pausa de 5 s prendeu o jogo"), Lentos <= 12);
    E.CameraLenta = 0.3f;
    TestNearlyEqual(TEXT("a câmera lenta não vale fora do golpe"), E.Passo(1.f / 60.f, ++Q), 0.3f, 1.e-6f);
    E.Golpear(0.06f, ++Q);
    TestNearlyEqual(TEXT("em câmera lenta, o golpe acelerou o jogo"), E.Passo(1.f / 60.f, ++Q), 0.015f, 1.e-6f);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTremorEMolaTeste, "Forja.Impacto.TremorEMola", SinaisDoImpacto)
bool FTremorEMolaTeste::RunTest(const FString& Parameters)
{
    FTremorPorTrauma T; T.Bater(1.f); double Antes = T.Passo(1.f / 240.f).X, Salto = 0.; int32 Voltas = 0;
    for (int32 i = 0; i < 119; i++) { const double X = T.Passo(1.f / 240.f).X; Salto = FMath::Max(Salto, FMath::Abs(X - Antes)); Voltas += X * Antes < 0. ? 1 : 0; Antes = X; }
    TestTrue(TEXT("o tremor pula de um quadro para o outro"), Salto < 6.);
    TestTrue(TEXT("o tremor não vai e volta"), Voltas > 5);
    for (int32 i = 0; i < 20; i++) { T.Bater(0.6f); }
    for (int32 i = 0; i < 240; i++) { TestTrue(TEXT("vinte golpes juntos passaram do tremor máximo"), FMath::Abs(T.Passo(1.f / 240.f).X) <= T.Maximo); }
    TestNearlyEqual(TEXT("1 s depois de vinte golpes, a câmera ainda treme"), T.Passo(1.f / 240.f).X, 0., 1.e-9);

    double Min[2] = {1., 1.}; int32 k = 0;
    for (const int32 Fps : {30, 144}) { FMolaDeImpacto M; M.Chutar(-3.f); M.Chutar(-3.f); for (int32 i = 0; i < Fps; i++) { Min[k] = FMath::Min(Min[k], M.Passo(1.f / Fps).Z); } k++; }
    TestNearlyEqual(TEXT("a mola depende da taxa de quadros"), Min[0], Min[1], 0.02);
    TestTrue(TEXT("dois chutes seguidos não se somaram"), Min[0] < 0.83);
    FMolaDeImpacto Doida; Doida.Chutar(-99.f);
    TestNearlyEqual(TEXT("o alvo virou panqueca"), Doida.Passo(0.05f).Z, 0.5, 1.e-9);
    Doida.Chutar(400.f);
    TestNearlyEqual(TEXT("o alvo virou agulha"), Doida.Passo(0.05f).Z, 1.6, 1.e-9);
    return !HasAnyErrors();
}
#endif
