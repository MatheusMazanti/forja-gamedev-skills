// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.PuloEmRede.
// Uma rede de mentira liga duas cópias da mesma conta, na ordem do Character Movement: o cliente decide, move, guarda e envia; o servidor refaz e confere.
#include "Misc/AutomationTest.h"
#include "PuloSimulado.h"

#if WITH_DEV_AUTOMATION_TESTS
namespace
{
    constexpr auto SinaisDaRede = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;
    constexpr double Tolerancia = 1.732; // cm: raiz de 3, o MAXPOSITIONERRORSQUARED

    struct FFase { double Some = 1.e9, Volta = 2.e9, Degrau = 0.; }; // o chão some em X = Some e volta em X = Volta, com esta altura
    struct FCorpo { double X = 0., Z = 0., Vz = 0., Topo = 0.; bool bNoChao = true; FEstadoDoPulo Pulo; int32 Pulos = 0; };

    void Andar(FCorpo& C, const FPuloSimulado& Conta, const FDashSimulado& Dash, const FPedidoDePulo& Pedido, const FFase& Fase, float Dt)
    {
        const float DoDash = Dash.Passo(C.Pulo, Pedido.bDash, Dt);
        if (C.Pulo.bNoDash) { C.Vz = 0.; }
        if (Conta.Passo(C.Pulo, Pedido, C.bNoChao, !C.Pulo.bNoDash, Dt, C.Vz)) { C.bNoChao = false; C.Pulos++; }
        C.X += (C.Pulo.bNoDash ? DoDash : Pedido.bCorrendo ? 800. : 500.) * Dt;
        const bool bTem = C.X < Fase.Some || C.X >= Fase.Volta;
        const double Piso = C.X >= Fase.Volta ? Fase.Degrau : 0.;
        if (C.bNoChao && bTem) { return; }
        C.bNoChao = false;
        const double Antes = C.Vz;
        C.Vz -= C.Pulo.bNoDash ? 0. : Conta.GravidadeDe(C.Vz) * Dt;
        C.Z += (Antes + C.Vz) * 0.5 * Dt;
        C.Topo = FMath::Max(C.Topo, C.Z);
        if (bTem && C.Vz <= 0. && C.Z <= Piso) { C.Z = Piso; C.Vz = 0.; C.bNoChao = true; }
    }

    struct FToque { double De = 0., Ate = 0.; }; // s em que o botão ficou apertado
    struct FGuardado { double Quando = 0.; float Dt = 0.f; uint8 Bits = 0; FEstadoDoPulo Antes; double X = 0., Z = 0.; };
    struct FPacote { double Chega = 0.; TArray<FGuardado> Passos; };
    struct FResposta { double Chega = 0., Quando = 0.; bool bCorrige = false; FCorpo Certo; };

    struct FPartida
    {
        FPuloSimulado NoCliente, NoServidor;
        FDashSimulado DashNoCliente, DashNoServidor;
        FFase Fase;
        float Hz = 60.f;
        double Atraso = 0.05;      // s, em cada sentido
        float Perda = 0.f;         // fração dos pacotes
        double Empurrao = -1.;     // s em que o servidor levanta o corpo sem o cliente saber
        TArray<FToque> Toques, Dashes, Corridas;

        FCorpo Cliente, Servidor;
        int32 Correcoes = 0;
        double MaiorErro = 0.;

        void Jogar(double Duracao, int32 Semente = 1)
        {
            FRandomStream Sorte(Semente);
            FRepeticaoDoPulo Repeticao;
            TArray<FGuardado> Guardados; TArray<FPacote> Ida; TArray<FResposta> Volta;
            double Recebido = 0.; uint8 Confirmado = 0; bool bAntes = false, bAntesDash = false, bEmpurrou = false;
            const float Dt = 1.f / Hz;
            const int32 Total = FMath::RoundToInt(Duracao * Hz);
            for (int32 i = 1; i <= Total; i++)
            {
                const double Agora = i * static_cast<double>(Dt);
                // Cliente: primeiro as respostas do servidor, depois o passo novo.
                while (!Volta.IsEmpty() && Volta[0].Chega <= Agora)
                {
                    const FResposta R = Volta[0]; Volta.RemoveAt(0);
                    while (!Guardados.IsEmpty() && Guardados[0].Quando <= R.Quando + 1.e-9) { Confirmado = Guardados[0].Bits; Guardados.RemoveAt(0); }
                    if (!R.bCorrige) { continue; }
                    const FEstadoDoPulo Estado = Cliente.Pulo; const int32 Pulos = Cliente.Pulos;
                    Cliente = R.Certo; Cliente.Pulo = Estado; Cliente.Pulos = Pulos;
                    Repeticao.Comecar();
                    for (FGuardado& G : Guardados)
                    {
                        Repeticao.Preparar(Cliente.Pulo, G.Antes);
                        Andar(Cliente, NoCliente, DashNoCliente, FPedidoDePulo::De(G.Bits), Fase, G.Dt);
                        G.X = Cliente.X; G.Z = Cliente.Z;
                    }
                    Cliente.Pulos = Pulos; // o som e a poeira do pulo não tocam de novo na repetição
                }
                auto Em = [Agora](const TArray<FToque>& Lista) { for (const FToque& T : Lista) { if (Agora >= T.De && Agora < T.Ate) { return true; } } return false; };
                FPedidoDePulo Pedido; Pedido.bSegurando = Em(Toques); Pedido.bApertou = Pedido.bSegurando && !bAntes; bAntes = Pedido.bSegurando;
                Pedido.bCorrendo = Em(Corridas); Pedido.bDash = Em(Dashes) && !bAntesDash; bAntesDash = Em(Dashes);
                FGuardado G; G.Quando = Agora; G.Dt = Dt; G.Bits = Pedido.Bits(); G.Antes = Cliente.Pulo;
                Andar(Cliente, NoCliente, DashNoCliente, Pedido, Fase, Dt);
                G.X = Cliente.X; G.Z = Cliente.Z;
                FPacote P; P.Chega = Agora + Atraso;
                for (const FGuardado& Velho : Guardados) { if (Velho.Bits != Confirmado) { P.Passos.Add(Velho); break; } } // o mais velho que importa vai de novo
                P.Passos.Add(G); Guardados.Add(G);
                if (Sorte.FRand() >= Perda) { Ida.Add(P); }

                // Servidor: anda só quando chega um passo, com o tempo que passou desde o último.
                while (!Ida.IsEmpty() && Ida[0].Chega <= Agora)
                {
                    const FPacote Chegou = Ida[0]; Ida.RemoveAt(0);
                    for (const FGuardado& Passo : Chegou.Passos)
                    {
                        if (Passo.Quando <= Recebido + 1.e-9) { continue; }
                        if (Empurrao > 0. && Passo.Quando >= Empurrao && !bEmpurrou) { bEmpurrou = true; Servidor.Z += 30.; }
                        Andar(Servidor, NoServidor, DashNoServidor, FPedidoDePulo::De(Passo.Bits), Fase, static_cast<float>(Passo.Quando - Recebido));
                        Recebido = Passo.Quando;
                        const double Erro = FMath::Sqrt(FMath::Square(Servidor.X - Passo.X) + FMath::Square(Servidor.Z - Passo.Z));
                        FResposta R; R.Chega = Agora + Atraso; R.Quando = Recebido; R.bCorrige = Erro > Tolerancia; R.Certo = Servidor;
                        MaiorErro = FMath::Max(MaiorErro, Erro); Correcoes += R.bCorrige ? 1 : 0;
                        Volta.Add(R);
                    }
                }
            }
        }
    };
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPuloConcordaTeste, "Forja.PuloEmRede.Concorda", SinaisDaRede)
bool FPuloConcordaTeste::RunTest(const FString& Parameters)
{
    for (const float Hz : {30.f, 60.f, 144.f})
    {
        FPartida Borda; Borda.Hz = Hz; Borda.Fase.Some = 250.; Borda.Fase.Volta = 700.; Borda.Toques = {{0.56, 0.96}}; // 0,06 s depois da borda
        Borda.Jogar(2.);
        TestEqual(TEXT("na borda, o servidor pulou uma vez"), Borda.Servidor.Pulos, 1);
        TestEqual(TEXT("na borda, o servidor corrigiu o cliente"), Borda.Correcoes, 0);

        FPartida Tarde; Tarde.Hz = Hz; Tarde.Fase = Borda.Fase; Tarde.Toques = {{0.64, 0.96}}; // 0,14 s depois da borda
        Tarde.Jogar(0.75);
        TestEqual(TEXT("pulou 0,14 s depois da borda"), Tarde.Servidor.Pulos, 0);
        TestEqual(TEXT("ao recusar o pulo tarde, o servidor corrigiu o cliente"), Tarde.Correcoes, 0);

        FPartida Cedo; Cedo.Hz = Hz; Cedo.Toques = {{0.2, 0.5}, {0.76, 1.2}}; // o segundo aperto, 0,08 s antes de pousar
        Cedo.Jogar(2.);
        TestEqual(TEXT("o aperto antes de pousar valeu no servidor"), Cedo.Servidor.Pulos, 2);
        TestEqual(TEXT("com o aperto guardado, o servidor corrigiu o cliente"), Cedo.Correcoes, 0);
        TestNearlyEqual(TEXT("altura do pulo no servidor"), Cedo.Servidor.Topo, 220., 220. * 0.02);

        FPartida Dobro; Dobro.Hz = Hz; Dobro.Toques = {{0.2, 0.23}, {0.27, 0.5}};
        Dobro.Jogar(2.);
        TestEqual(TEXT("apertar de novo no ar deu pulo duplo"), Dobro.Servidor.Pulos, 1);

        FPartida Curto; Curto.Hz = Hz; Curto.Toques = {{0.2, 0.25}};
        Curto.Jogar(2.);
        TestEqual(TEXT("soltar cedo fez o servidor corrigir"), Curto.Correcoes, 0);
        TestTrue(TEXT("soltar cedo não cortou o pulo no servidor"), Curto.Servidor.Topo > 90. && Curto.Servidor.Topo < 150.);
    }
    return !HasAnyErrors();
}

// 500 cm em 0,18 s, no chão e no ar, em qualquer taxa de quadros. O segundo pedido, 0,3 s depois, ainda está na espera.
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FDashTeste, "Forja.PuloEmRede.Dash", SinaisDaRede)
bool FDashTeste::RunTest(const FString& Parameters)
{
    for (const float Hz : {30.f, 60.f, 144.f})
    {
        for (const bool bNoAr : {false, true})
        {
            FPartida P; P.Hz = Hz; P.Dashes = {{0.41, 0.46}, {0.71, 0.76}}; if (bNoAr) { P.Toques = {{0.21, 0.6}}; }
            P.Jogar(2.);
            TestNearlyEqual(TEXT("cm do dash"), P.Cliente.X - 500. * (2. - FMath::CeilToInt(0.18f * Hz) / Hz), 500., 1.); // tirando o que andou fora dele
            TestEqual(TEXT("no dash, o servidor corrigiu o cliente"), P.Correcoes, 0);
        }
        FPartida Corre; Corre.Hz = Hz; Corre.Corridas = {{0.5, 1.5}};
        Corre.Jogar(2.);
        TestNearlyEqual(TEXT("cm correndo por 1 s"), Corre.Cliente.X, 1300., 11.);
        TestEqual(TEXT("na corrida, o servidor corrigiu o cliente"), Corre.Correcoes, 0);
    }
    return !HasAnyErrors();
}

// LaunchCharacter de 2000 cm/s com os números de fábrica: atrito 8, vezes 2 ao frear, mais 2048 cm/s². No ar, nada disso vale.
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FEmpurraoTeste, "Forja.PuloEmRede.Empurrao", SinaisDaRede)
bool FEmpurraoTeste::RunTest(const FString& Parameters)
{
    double V = 2000., NoChao = 0.; const double Dt = 0.0001;
    while (V > 0.) { NoChao += V * Dt; V -= (V * 8. * 2. + 2048.) * Dt; }
    TestNearlyEqual(TEXT("cm do empurrão no chão"), NoChao, 102., 2.);
    TestNearlyEqual(TEXT("cm do empurrão no ar, em um pulo de 0,64 s"), 2000. * (FPuloSimulado().AteTopo + FPuloSimulado().Queda), 1280., 1.);
    return !HasAnyErrors();
}

// Os números do texto: 100 ms de ping, 60 quadros por segundo, e um servidor que não conhece a ajuda.
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPuloSoNoClienteTeste, "Forja.PuloEmRede.SoNoCliente", SinaisDaRede)
bool FPuloSoNoClienteTeste::RunTest(const FString& Parameters)
{
    FPartida Borda; Borda.NoServidor.Borda = 0.f; Borda.Fase.Some = 250.; Borda.Fase.Volta = 700.; Borda.Toques = {{0.56, 0.96}};
    Borda.Jogar(2.);
    TestEqual(TEXT("sem a borda, o servidor aceitou o pulo"), Borda.Servidor.Pulos, 0);
    TestNearlyEqual(TEXT("cm do puxão sem a borda no servidor"), Borda.MaiorErro, 171., 3.);

    FPartida Cedo; Cedo.NoServidor.Memoria = 0.001f; Cedo.Toques = {{0.2, 0.5}, {0.76, 1.2}};
    Cedo.Jogar(2.);
    TestNearlyEqual(TEXT("cm do puxão sem a memória no servidor"), Cedo.MaiorErro, 105., 3.);

    FPartida Curto; Curto.NoServidor.AlturaMinima = 220.f; Curto.Toques = {{0.2, 0.25}};
    Curto.Jogar(2.);
    TestNearlyEqual(TEXT("cm do puxão sem o corte no servidor"), Curto.MaiorErro, 36., 3.);

    FPartida Dash; Dash.DashNoServidor.Distancia = 90.f; Dash.Dashes = {{0.41, 0.46}}; // o servidor segue andando
    Dash.Jogar(2.);
    TestNearlyEqual(TEXT("cm do puxão sem o dash no servidor"), Dash.MaiorErro, 228., 3.);
    return !HasAnyErrors();
}

// O servidor levanta o corpo 30 cm sem avisar, em vários momentos. O cliente refaz os passos e precisa chegar ao mesmo pulo.
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FRepeticaoTeste, "Forja.PuloEmRede.Repeticao", SinaisDaRede)
bool FRepeticaoTeste::RunTest(const FString& Parameters)
{
    for (const double Atraso : {0.05, 0.1})
    {
        for (int32 i = 0; i < 30; i++)
        {
            FPartida Borda; Borda.Atraso = Atraso; Borda.Empurrao = 0.3 + 0.02 * i; Borda.Fase.Some = 250.; Borda.Fase.Volta = 900.; Borda.Toques = {{0.56, 0.96}};
            Borda.Jogar(3.);
            TestTrue(TEXT("ao refazer os passos, o pulo da borda se perdeu"), Borda.MaiorErro < 30.1);

            FPartida Cedo; Cedo.Atraso = Atraso; Cedo.Empurrao = 0.3 + 0.02 * i; Cedo.Toques = {{0.2, 0.5}, {0.76, 1.2}};
            Cedo.Jogar(3.);
            TestTrue(TEXT("ao refazer os passos, o aperto guardado se perdeu"), Cedo.MaiorErro < 30.1);
            TestEqual(TEXT("o servidor pulou duas vezes"), Cedo.Servidor.Pulos, 2);

            FPartida Dash; Dash.Atraso = Atraso; Dash.Empurrao = 0.3 + 0.02 * i; Dash.Dashes = {{0.41, 0.46}};
            Dash.Jogar(3.);
            TestTrue(TEXT("ao refazer os passos, o dash se perdeu"), Dash.MaiorErro < 30.1);
        }
    }
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPuloComPerdaTeste, "Forja.PuloEmRede.Perda", SinaisDaRede)
bool FPuloComPerdaTeste::RunTest(const FString& Parameters)
{
    for (int32 Semente = 1; Semente <= 200; Semente++)
    {
        FPartida P; P.Perda = 0.2f; P.Fase.Some = 250.; P.Fase.Volta = 700.; P.Toques = {{0.56, 0.96}, {1.5, 1.55}, {2.1, 2.4}};
        P.Jogar(4., Semente);
        TestTrue(TEXT("com 20% de perda, algum pulo sumiu ou dobrou"), P.Servidor.Pulos == 3 && P.Cliente.Pulos == 3);
        TestNearlyEqual(TEXT("com perda, os dois terminaram em alturas diferentes"), P.Cliente.Z, P.Servidor.Z, 0.01);
    }
    return !HasAnyErrors();
}
#endif
