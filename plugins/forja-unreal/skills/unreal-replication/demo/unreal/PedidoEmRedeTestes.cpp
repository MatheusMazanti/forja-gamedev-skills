// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.Rede.
#include "Misc/AutomationTest.h"
#include "RegrasDoPedido.h"
#include <limits>

#if WITH_DEV_AUTOMATION_TESTS
namespace
{
    constexpr auto SinaisDoPedido = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;

    /** O botão apertado por um minuto. Devolve quantos tiros saíram e quantos o servidor recusou, com cada pacote chegando em um atraso diferente. */
    void RajadaNaRede(double Hz, double Variacao, double FolgaDoServidor, int32& Saiu, int32& Recusados)
    {
        FCadencia NaMao, NoServidor(0.1, FolgaDoServidor); const FRandomStream Sorte(7);
        Saiu = Recusados = 0; double Chegada = 0.;
        for (int32 Quadro = 0; Quadro < FMath::RoundToInt(60. * Hz); Quadro++)
        {
            const double Agora = 1. + Quadro / Hz;
            if (!NaMao.Passa(Agora)) { continue; }
            Saiu++;
            Chegada = FMath::Max(Chegada, Agora + 0.05 + Variacao * Sorte.GetFraction()); // RPC confiável chega em ordem
            Recusados += NoServidor.Passa(Chegada) ? 0 : 1;
        }
    }
    ERecusaDeTiro JulgarTiro(const FVector& Origem, const FVector& Direcao, const FVector& Mira = FVector::ForwardVector, const FVector& Velocidade = FVector::ZeroVector)
    {
        FRegrasDoTiro Regras;
        return Regras.Julgar({Origem, Direcao}, {FVector(0., 0., 160.), Mira, Velocidade}, 5.);
    }
    FVector GiradoNoPlano(double Graus) { return FRotator(0., Graus, 0.).Vector(); }
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FCadenciaEmRedeTeste, "Forja.Rede.Cadencia", SinaisDoPedido)
bool FCadenciaEmRedeTeste::RunTest(const FString& Parameters)
{
    for (const double Hz : {30., 60., 144.})
    {
        int32 Saiu, Recusados;
        RajadaNaRede(Hz, 0.08, 0.15, Saiu, Recusados);
        TestNearlyEqual(TEXT("em um minuto saem 600 tiros em qualquer taxa de quadros"), Saiu, 600., 2.);
        TestEqual(TEXT("com 80 ms de variação na rede, nenhum tiro honesto é recusado"), Recusados, 0);
        RajadaNaRede(Hz, 0.08, 0., Saiu, Recusados);
        TestTrue(TEXT("sem folga, o servidor recusaria um terço dos tiros honestos"), Recusados > 200);
        AddInfo(FString(TEXT("recusados sem folga: ")) + FString::FromInt(Recusados));
    }
    FCadencia NoServidor(0.1, 0.15); int32 Aceitos = 0;
    for (int32 i = 0; i < 500; i++) { Aceitos += NoServidor.Passa(1. + i * 0.02) ? 1 : 0; }
    TestTrue(TEXT("quem pede 50 tiros por segundo leva 10"), Aceitos <= 102);
    FCadencia Quieto(0.1, 0.15); Aceitos = 0; Quieto.Passa(1.);
    for (int32 i = 0; i < 100; i++) { Aceitos += Quieto.Passa(61.) ? 1 : 0; }
    TestEqual(TEXT("um minuto parado não guarda tiro: a rajada rende 2"), Aceitos, 2);
    TestFalse(TEXT("relógio que não é número não libera tiro"), FCadencia().Passa(std::numeric_limits<double>::quiet_NaN()));
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FJulgarTiroTeste, "Forja.Rede.Tiro", SinaisDoPedido)
bool FJulgarTiroTeste::RunTest(const FString& Parameters)
{
    const FVector Olhos(0., 0., 160.), Frente = FVector::ForwardVector; const double Nan = std::numeric_limits<double>::quiet_NaN();
    TestTrue(TEXT("tiro normal vale"), JulgarTiro(Olhos, Frente) == ERecusaDeTiro::Nenhuma);
    TestTrue(TEXT("correndo a 600 cm/s, 0,2 s de atraso ainda vale"), JulgarTiro(Olhos + Frente * 120., Frente, Frente, Frente * 600.) == ERecusaDeTiro::Nenhuma);
    TestTrue(TEXT("caindo a 2200 cm/s, 0,1 s de atraso ainda vale"), JulgarTiro(Olhos - FVector(0., 0., 220.), Frente, Frente, FVector(0., 0., -2200.)) == ERecusaDeTiro::Nenhuma);
    TestTrue(TEXT("parado, atirar de 2 m do corpo não vale"), JulgarTiro(Olhos + Frente * 200., Frente) == ERecusaDeTiro::Origem);
    TestTrue(TEXT("virar 1800 graus por segundo com um pacote perdido ainda vale"), JulgarTiro(Olhos, GiradoNoPlano(1800. / 30. - 1.)) == ERecusaDeTiro::Nenhuma);
    TestTrue(TEXT("atirar para trás não vale"), JulgarTiro(Olhos, GiradoNoPlano(180.)) == ERecusaDeTiro::Angulo);
    TestTrue(TEXT("direção nula não vale"), JulgarTiro(Olhos, FVector::ZeroVector) == ERecusaDeTiro::Direcao);
    TestTrue(TEXT("direção que não é número não vale"), JulgarTiro(Olhos, FVector(Nan, 0., 0.)) != ERecusaDeTiro::Nenhuma);
    TestTrue(TEXT("origem que não é número não vale"), JulgarTiro(FVector(0., Nan, 0.), Frente) == ERecusaDeTiro::Origem);

    FRegrasDoTiro Regras; const FCorpoNoServidor Corpo{Olhos, Frente, FVector::ZeroVector};
    Regras.Julgar({Olhos + Frente * 900., Frente}, Corpo, 5.);
    TestTrue(TEXT("pedido recusado não gasta a vez do próximo"), Regras.Julgar({Olhos, Frente}, Corpo, 5.) == ERecusaDeTiro::Nenhuma);
    TestTrue(TEXT("porta a 3 m, com alcance de 2,5 m e o corpo parado, vale"), FDistanciaPermitida().Vale(300., 250., 0.));
    TestFalse(TEXT("porta a 20 m não vale"), FDistanciaPermitida().Vale(2000., 250., 600.));
    return !HasAnyErrors();
}
#endif
