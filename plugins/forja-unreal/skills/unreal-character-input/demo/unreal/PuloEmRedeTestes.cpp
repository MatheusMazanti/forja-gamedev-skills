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

    void Andar(FCorpo& C, const FPuloSimulado& Conta, const FPedidoDePulo& Pedido, const FFase& Fase, float Dt)
    {
        if (Conta.Passo(C.Pulo, Pedido, C.bNoChao, true, Dt, C.Vz)) { C.bNoChao = false; C.Pulos++; }
        C.X += 500. * Dt;
        const bool bTem = C.X < Fase.Some || C.X >= Fase.Volta;
        const double Piso = C.X >= Fase.Volta ? Fase.Degrau : 0.;
        if (C.bNoChao && bTem) { return; }
        C.bNoChao = false;
        const double Antes = C.Vz;
        C.Vz -= Conta.GravidadeDe(C.Vz) * Dt;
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
        FFase Fase;
        float Hz = 60.f;
        double Atraso = 0.05;      // s, em cada sentido
        float Perda = 0.f;         // fração dos pacotes
        double Empurrao = -1.;     // s em que o servidor levanta o corpo sem o cliente saber
        TArray<FToque> Toques;

        FCorpo Cliente, Servidor;
        int32 Correcoes = 0;
        double MaiorErro = 0.;

        void Jogar(double Duracao, int32 Semente = 1)
        {
            FRandomStream Sorte(Semente);
            FRepeticaoDoPulo Repeticao;
            TArray<FGuardado> Guardados; TArray<FPacote> Ida; TArray<FResposta> Volta;
            double Recebido = 0.; uint8 Confirmado = 0; bool bAntes = false, bEmpurrou = false;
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
                        Andar(Cliente, NoCliente, FPedidoDePulo::De(G.Bits), Fase, G.Dt);
                        G.X = Cliente.X; G.Z = Cliente.Z;
                    }
                    Cliente.Pulos = Pulos; // o som e a poeira do pulo não tocam de novo na repetição
                }
                FPedidoDePulo Pedido; for (const FToque& T : Toques) { Pedido.bSegurando = Pedido.bSegurando || (Agora >= T.De && Agora < T.Ate); } Pedido.bApertou = Pedido.bSegurando && !bAntes; bAntes = Pedido.bSegurando;
                FGuardado G; G.Quando = Agora; G.Dt = Dt; G.Bits = Pedido.Bits(); G.Antes = Cliente.Pulo;
                Andar(Cliente, NoCliente, Pedido, Fase, Dt);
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
                        Andar(Servidor, NoServidor, FPedidoDePulo::De(Passo.Bits), Fase, static_cast<float>(Passo.Quando - Recebido));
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
