// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.IA.
#include "Misc/AutomationTest.h"
#include "GolpeComAviso.h"
#include "MemoriaDoAlvo.h"

#if WITH_DEV_AUTOMATION_TESTS
namespace ForjaIA // com nome, e não anônimo: a Unreal junta vários .cpp em um só, e dois "Sinais" anônimos colidem
{
    using E = EConhecimentoDoAlvo;
    constexpr auto Sinais = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;
    const FVector Alvo(1000., 300., 0.), Outro(-500., 0., 0.);

    void Rodar(FMemoriaDoAlvo& M, bool bVe, double Distancia, float Segundos) { for (int32 k = 0; k < FMath::RoundToInt(Segundos * 60.f); k++) { M.Passo(bVe, Alvo, Distancia, 1.f / 60.f); } }
    /** Segundos até a memória chegar neste conhecimento; 60 é "não chegou". */
    float Ate(FMemoriaDoAlvo& M, E Qual, bool bVe, double Distancia, int32 Hz = 60)
    {
        int32 k = 0;
        for (; k < Hz * 60 && M.Conhecimento() != Qual; k++) { M.Passo(bVe, Alvo, Distancia, 1.f / Hz); }
        return static_cast<float>(k) / Hz;
    }
    /** Um golpe inteiro, com o alvo indo para outro lugar durante o aviso. Devolve se pegou e quanto cada fase durou. */
    bool Golpear(const FVector& Antes, const FVector& Depois, bool bParede, int32 Hz, TArray<float>& Duracao)
    {
        FGolpeComAviso G; G.Comecar(FVector::ZeroVector, Antes);
        bool bPegou = false;
        Duracao.Init(0.f, 4);
        for (int32 k = 0; k < Hz * 5 && G.Fase() != EFaseDoGolpe::Parado; k++)
        {
            Duracao[static_cast<int32>(G.Fase())] += 1.f / Hz;
            bPegou = G.Passo(FVector::ZeroVector, Depois, bParede, 1.f / Hz) || bPegou;
        }
        return bPegou;
    }
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMemoriaDoAlvoTeste, "Forja.IA.Memoria", ForjaIA::Sinais)
bool FMemoriaDoAlvoTeste::RunTest(const FString& Parameters)
{
    using namespace ForjaIA;
    for (const int32 Hz : {30, 60, 144})
    {
        FMemoriaDoAlvo Longe, Perto;
        TestNearlyEqual(TEXT("a 10 m, desconfia em 0,3 s"), Ate(Longe, E::Suspeita, true, 1000., Hz), 0.3f, 1.6f / Hz);
        TestNearlyEqual(TEXT("e tem certeza em 0,6 s"), 0.3f + Ate(Longe, E::Certeza, true, 1000., Hz), 0.6f, 3.2f / Hz);
        TestNearlyEqual(TEXT("a 5 m, tem certeza em 0,38 s"), Ate(Perto, E::Certeza, true, 500., Hz), 0.375f, 1.6f / Hz);
        TestNearlyEqual(TEXT("sem ver, a certeza vira suspeita em 3 s"), Ate(Longe, E::Suspeita, false, 0., Hz), 3.f, 1.6f / Hz);
        TestNearlyEqual(TEXT("e a suspeita acaba 10 s depois do último estímulo"), 3.f + Ate(Longe, E::Nada, false, 0., Hz), 10.f, 3.2f / Hz);
    }
    {
        FMemoriaDoAlvo M; Rodar(M, true, 1000., 0.2f); Rodar(M, false, 0., 1.f);
        TestTrue(TEXT("quem passa rápido na frente não é notado"), M.Conhecimento() == E::Nada);
    }
    {
        FMemoriaDoAlvo M; M.Ouviu(Outro);
        TestTrue(TEXT("barulho dá suspeita, e não certeza"), M.Conhecimento() == E::Suspeita && M.Lugar() == Outro);
        TestNearlyEqual(TEXT("desconfiado, nota na metade do tempo"), Ate(M, E::Certeza, true, 1000.), 0.3f, 0.03f);
        TestTrue(TEXT("a visão corrige o lugar"), M.Lugar() == Alvo);
        M.Ouviu(Outro);
        TestTrue(TEXT("com certeza, um barulho não o distrai"), M.Lugar() == Alvo);
    }
    {
        FMemoriaDoAlvo M; M.Feriu(Outro);
        TestTrue(TEXT("dano dá certeza na hora, no lugar de onde veio"), M.Conhecimento() == E::Certeza && M.Lugar() == Outro);
        for (int32 k = 0; k < 4; k++) { Rodar(M, false, 0., 2.f); Rodar(M, true, 1000., 0.05f); }
        TestTrue(TEXT("ver de relance renova a certeza"), M.Conhecimento() == E::Certeza);
    }
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FGolpeComAvisoTeste, "Forja.IA.Golpe", ForjaIA::Sinais)
bool FGolpeComAvisoTeste::RunTest(const FString& Parameters)
{
    using namespace ForjaIA;
    const auto Girado = [](double Graus) { const double R = FMath::DegreesToRadians(Graus); return FVector(150. * FMath::Cos(R), 150. * FMath::Sin(R), 0.); };
    const FVector Perto = Girado(0.);
    TArray<float> Duracao;
    for (const int32 Hz : {30, 60, 144})
    {
        TestTrue(TEXT("quem fica parado leva o golpe"), Golpear(Perto, Perto, false, Hz, Duracao));
        TestNearlyEqual(TEXT("0,45 s de aviso"), Duracao[1], 0.45f, 1.1f / Hz);
        TestNearlyEqual(TEXT("0,15 s de golpe"), Duracao[2], 0.15f, 1.1f / Hz);
        TestNearlyEqual(TEXT("0,9 s de descanso"), Duracao[3], 0.9f, 1.1f / Hz);
    }
    FGolpeComAviso Varios; // o mesmo objeto bate a partida inteira: o segundo golpe avisa tanto quanto o primeiro
    for (int32 Golpe = 1; Golpe <= 4; Golpe++)
    {
        Varios.Comecar(FVector::ZeroVector, Perto);
        int32 Passos = 0;
        for (; Passos < 300 && Varios.Fase() == EFaseDoGolpe::Aviso; Passos++) { Varios.Passo(FVector::ZeroVector, Perto, false, 1.f / 60.f); }
        TestNearlyEqual(TEXT("do segundo golpe em diante, 0,45 s de aviso"), Passos / 60.f, 0.45f, 1.1f / 60.f);
        if (Golpe == 2) { Varios.Cancelar(); continue; }
        for (int32 k = 0; k < 300 && Varios.Fase() != EFaseDoGolpe::Parado; k++) { Varios.Passo(FVector::ZeroVector, Perto, false, 1.f / 60.f); }
    }
    TestTrue(TEXT("sair 58° para o lado não salva"), Golpear(Perto, Girado(58.), false, 60, Duracao));
    TestFalse(TEXT("sair 62° para o lado salva"), Golpear(Perto, Girado(62.), false, 60, Duracao));
    TestFalse(TEXT("rolar para as costas salva"), Golpear(Perto, Girado(180.), false, 60, Duracao));
    TestFalse(TEXT("recuar para 2,1 m salva"), Golpear(Perto, FVector(210., 0., 0.), false, 60, Duracao));
    TestFalse(TEXT("o golpe não atravessa a parede"), Golpear(Perto, Perto, true, 60, Duracao));

    FGolpeComAviso G; G.Comecar(FVector::ZeroVector, Perto);
    G.Passo(FVector::ZeroVector, Perto, false, 0.2f); G.Cancelar();
    bool bPegou = false;
    for (int32 k = 0; k < 120; k++) { bPegou = G.Passo(FVector::ZeroVector, Perto, false, 1.f / 60.f) || bPegou; }
    TestFalse(TEXT("cancelar no aviso impede o golpe"), bPegou);
    return !HasAnyErrors();
}
#endif
