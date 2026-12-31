// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.Rede.
#include "Misc/AutomationTest.h"
#include "RegrasDoPedido.h"
#include <limits>

#if WITH_DEV_AUTOMATION_TESTS
namespace
{
    constexpr auto SinaisDoPedido = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;

    struct FRedeDoTiro { double Ping = 0., Variacao = 0., Perda = 0., Hz = 60., Velocidade = 0.; };
    struct FContaDaRajada { int32 Saiu = 0, Cadencia = 0, Origem = 0; };

    /** O botão apertado por 10 minutos, com o julgamento inteiro do servidor. O RPC confiável chega em ordem: o que se perde volta quando o cliente nota a falta, e segura os seguintes. */
    FContaDaRajada RajadaNaRede(const FRedeDoTiro& Rede, FRegrasDoTiro Regras = FRegrasDoTiro())
    {
        FCadencia NaMao; const FRandomStream Sorte(7); FContaDaRajada Conta; double Chegada = 0.;
        for (int32 Quadro = 0; Quadro < FMath::RoundToInt(600. * Rede.Hz); Quadro++)
        {
            const double Agora = 1. + Quadro / Rede.Hz;
            if (!NaMao.Passa(Agora)) { continue; }
            Conta.Saiu++;
            double Envio = Agora;
            while (Sorte.GetFraction() < Rede.Perda) { Envio += Rede.Ping + 1. / 30. + 1. / Rede.Hz; }
            Chegada = FMath::Max(Chegada, Envio + Rede.Ping / 2. + Rede.Variacao * Sorte.GetFraction());
            const double Lido = FMath::CeilToInt(Chegada * 30.) / 30.; // o servidor lê a rede 30 vezes por segundo
            const FVector Frente = FVector::ForwardVector, DeOnde = Frente * (Rede.Velocidade * Agora), Corpo = Frente * (Rede.Velocidade * (Lido - Rede.Ping / 2.)); // o movimento não espera o reenvio do tiro
            const ERecusaDeTiro Recusa = Regras.Julgar({DeOnde, Frente}, {Corpo, Frente, Frente * Rede.Velocidade}, Lido);
            Conta.Cadencia += Recusa == ERecusaDeTiro::Cadencia ? 1 : 0;
            Conta.Origem += Recusa == ERecusaDeTiro::Origem ? 1 : 0;
        }
        return Conta;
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
    FRegrasDoTiro Metade, Curta, Nenhuma; Metade.Cadencia.Folga = 0.3; Curta.Cadencia.Folga = 0.15; Nenhuma.Cadencia.Folga = 0.;
    for (const double Hz : {30., 60., 144.})
    {
        const FContaDaRajada Variando = RajadaNaRede({0.1, 0.08, 0., Hz}), Perdendo = RajadaNaRede({0.2, 0.02, 0.05, Hz});
        TestNearlyEqual(TEXT("em um minuto saem 600 tiros em qualquer taxa de quadros"), Variando.Saiu / 10., 600., 2.);
        TestEqual(TEXT("com 80 ms de variação na rede, nenhum tiro honesto é recusado"), Variando.Cadencia, 0);
        TestEqual(TEXT("com 200 ms de ping e 5% de perda, a cadência não recusa tiro honesto"), Perdendo.Cadencia, 0);
        TestTrue(TEXT("com 0,3 s de folga, custaria menos de 1 em 150"), RajadaNaRede({0.2, 0.02, 0.05, Hz}, Metade).Cadencia < 6000 / 150);
        TestTrue(TEXT("com 0,15 s de folga, o reenvio custaria mais de 1 tiro em 30, já com 100 ms"), RajadaNaRede({0.1, 0.02, 0.05, Hz}, Curta).Cadencia > 6000 / 30);
        TestTrue(TEXT("sem folga, a variação da rede custaria mais de 1 em 4"), RajadaNaRede({0.1, 0.08, 0., Hz}, Nenhuma).Cadencia > 6000 / 4);
        const FContaDaRajada Correndo = RajadaNaRede({0.2, 0.02, 0.05, Hz, 600.}), Ruim = RajadaNaRede({0.5, 0.02, 0.1, Hz}), RuimCorrendo = RajadaNaRede({0.5, 0.02, 0.1, Hz, 600.});
        TestTrue(TEXT("correndo, com 200 ms e 5%, menos de 1 em 50 é recusado"), Correndo.Cadencia + Correndo.Origem < 6000 / 50);
        TestTrue(TEXT("com 500 ms e 10% de perda, a recusa é normal: 1 em 15 parado"), Ruim.Cadencia > 6000 / 25 && Ruim.Cadencia < 6000 / 10);
        TestTrue(TEXT("e 1 em 3 correndo, pela origem"), RuimCorrendo.Origem > 6000 / 5 && RuimCorrendo.Origem < 6000 / 2);
        AddInfo(FString(TEXT("recusas em 6000: ")) + FString::FromInt(Correndo.Origem) + TEXT(" a 200 ms correndo, ") + FString::FromInt(Ruim.Cadencia) + TEXT(" a 500 ms parado, ") + FString::FromInt(RuimCorrendo.Origem) + TEXT(" correndo"));
    }
    const FPedidoDeTiro Bom{FVector::ZeroVector, FVector::ForwardVector}; const FCorpoNoServidor Parado{FVector::ZeroVector, FVector::ForwardVector, FVector::ZeroVector};
    FRegrasDoTiro NoServidor; int32 Aceitos = 0, PelaCadencia = 0;
    for (int32 i = 0; i < 500; i++)
    {
        const ERecusaDeTiro Recusa = NoServidor.Julgar(Bom, Parado, 1. + i * 0.02);
        Aceitos += Recusa == ERecusaDeTiro::Nenhuma ? 1 : 0; PelaCadencia += Recusa == ERecusaDeTiro::Cadencia ? 1 : 0;
    }
    TestTrue(TEXT("quem pede 50 tiros por segundo leva 10, e os da folga"), Aceitos >= 100 && Aceitos <= 107);
    TestEqual(TEXT("e o resto é recusado pela cadência"), PelaCadencia, 500 - Aceitos);
    FRegrasDoTiro Quieto; Aceitos = 0; Quieto.Julgar(Bom, Parado, 1.);
    for (int32 i = 0; i < 100; i++) { Aceitos += Quieto.Julgar(Bom, Parado, 61.) == ERecusaDeTiro::Nenhuma ? 1 : 0; }
    TestTrue(TEXT("um minuto parado não guarda mais que a folga: a rajada rende até 7"), Aceitos <= 7);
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
    TestTrue(TEXT("parado, 1,5 m do corpo também não vale"), JulgarTiro(Olhos + Frente * 150., Frente) == ERecusaDeTiro::Origem);
    TestTrue(TEXT("correndo a 600 cm/s, 3 m não vale"), JulgarTiro(Olhos + Frente * 300., Frente, Frente, Frente * 600.) == ERecusaDeTiro::Origem);
    TestTrue(TEXT("virar 1800 graus por segundo com um pacote perdido ainda vale"), JulgarTiro(Olhos, GiradoNoPlano(1800. / 30. - 1.)) == ERecusaDeTiro::Nenhuma);
    TestTrue(TEXT("atirar para trás não vale"), JulgarTiro(Olhos, GiradoNoPlano(180.)) == ERecusaDeTiro::Angulo);
    TestTrue(TEXT("atirar para o lado não vale"), JulgarTiro(Olhos, GiradoNoPlano(90.)) == ERecusaDeTiro::Angulo);
    TestTrue(TEXT("direção nula não vale"), JulgarTiro(Olhos, FVector::ZeroVector) == ERecusaDeTiro::Direcao);
    TestTrue(TEXT("direção que não é número não vale"), JulgarTiro(Olhos, FVector(Nan, 0., 0.)) != ERecusaDeTiro::Nenhuma);
    TestTrue(TEXT("origem que não é número não vale"), JulgarTiro(FVector(0., Nan, 0.), Frente) == ERecusaDeTiro::Origem);

    FRegrasDoTiro Regras; const FCorpoNoServidor Corpo{Olhos, Frente, FVector::ZeroVector};
    for (int32 i = 0; i < 20; i++) { Regras.Julgar({Olhos + Frente * 900., Frente}, Corpo, 5.); }
    TestTrue(TEXT("pedido recusado não gasta a vez do próximo"), Regras.Julgar({Olhos, Frente}, Corpo, 5.) == ERecusaDeTiro::Nenhuma);
    TestTrue(TEXT("porta a 3 m, com alcance de 2,5 m e o corpo parado, vale"), FDistanciaPermitida().Vale(300., 250., 0.));
    TestFalse(TEXT("porta a 20 m não vale"), FDistanciaPermitida().Vale(2000., 250., 600.));
    return !HasAnyErrors();
}
#endif
