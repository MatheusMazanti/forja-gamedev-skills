// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.Percurso.
#include "Misc/AutomationTest.h"
#include "Percurso.h"

#if WITH_DEV_AUTOMATION_TESTS
namespace ForjaPercurso // com nome, e não anônimo: a Unreal junta vários .cpp em um só, e dois "Sinais" anônimos colidem
{
    using E = ESituacaoDoPercurso;
    constexpr auto Sinais = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;
    FVector X(double V) { return FVector(V, 0., 0.); }

    /** Imita o path following da engine em linha reta. Quem chega para, e o caminho deixa de existir. */
    struct FAgente
    {
        FPercurso P;
        FVector Pos = FVector::ZeroVector;
        double Limite = 1.e9;     // x em que o navmesh acaba: alvo além dele é caminho parcial
        bool bPreso = false, bSemMapa = false;
        TArray<float> Pedidos;    // quando
        TArray<E> Fases;
        float T = 0.f;

        FAgente() { P.Comecar(0); }
        template <class FAlvo> void Rodar(int32 Hz, float Segundos, FAlvo Alvo)
        {
            for (int32 i = 0; i < FMath::RoundToInt(Hz * Segundos); i++, T += 1.f / Hz)
            {
                FLeituraDoPercurso L;
                L.Pes = Pos; L.Alvo = Alvo(T); L.bSemCaminho = bFalhou;
                L.Fim = FVector(FMath::Min(Destino.X, Limite), Destino.Y, Destino.Z); L.bParcial = Destino.X > Limite;
                if (P.Passo(L, 1.f / Hz)) { Pedidos.Add(T); bFalhou = bSemMapa; if (!bFalhou) { Destino = L.Alvo; bTem = true; } }
                if (Fases.IsEmpty() || Fases.Last() != P.Agora()) { Fases.Add(P.Agora()); }
                if (P.Agora() == E::Chegou || P.Agora() == E::SemAcesso) { bTem = false; }
                const FVector Falta = FVector(FMath::Min(Destino.X, Limite), Destino.Y, Destino.Z) - Pos;
                if (bTem && !bPreso && (P.Agora() == E::Andando || P.Agora() == E::Travou)) { Pos += Falta.GetClampedToMaxSize(400. / Hz); }
            }
        }
        bool Fez(const TArray<E>& Esperadas) const { return Fases == Esperadas; }

    private:
        FVector Destino = FVector::ZeroVector;
        bool bTem = false, bFalhou = false;
    };
    const TArray<E> Normal = {E::SemPedido, E::Andando, E::Chegou};
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPercursoChegaTeste, "Forja.Percurso.Chegar", ForjaPercurso::Sinais)
bool FPercursoChegaTeste::RunTest(const FString& Parameters)
{
    using namespace ForjaPercurso;
    const auto Fixo = [](double V) { return [V](float) { return X(V); }; };
    for (const int32 Hz : {30, 60, 144})
    {
        FAgente A; A.Rodar(Hz, 10.f, Fixo(1000.));
        TestTrue(TEXT("chega uma vez só, sem dizer antes que chegou"), A.Fez(Normal));
        TestEqual(TEXT("alvo parado: um caminho basta"), A.Pedidos.Num(), 1);
        TestTrue(TEXT("para a 60 cm do alvo"), A.Pos.X > 939.9 && A.Pos.X < 940.1 + 400. / Hz);
    }
    {
        FAgente A; A.Rodar(60, 5.f, Fixo(1000.)); // os vizinhos o empurram até 20 cm
        A.bPreso = true;
        for (int32 k = 0; k < 300; k++) { A.Pos = X(940. - 20. * FMath::Abs(FMath::Sin(k * 0.15))); A.Rodar(60, 1.f / 60.f, Fixo(1000.)); }
        TestTrue(TEXT("empurrão pequeno na borda não o faz tremer"), A.Fez(Normal));
    }
    {
        FAgente A; A.Rodar(60, 5.f, Fixo(1000.));
        A.Pos = X(800.); A.Rodar(60, 1.f, Fixo(1000.)); // sem esperar o segundo de "travado"
        TestTrue(TEXT("empurrado para longe, volta"), A.Pos.X > 935. && A.P.Agora() == E::Chegou);
    }
    {
        // 50 agentes de 0,5 m de raio encostados, com 5% de folga: quanto falta para o que ficou mais longe?
        TArray<double> Fila;
        for (int32 i = -9; i <= 9; i++) { for (int32 j = -9; j <= 9; j++) { Fila.Add(105. * FMath::Sqrt(static_cast<double>(i * i + j * j + i * j))); } }
        Fila.Sort();
        FAgente A; A.P.Grupo = 50;
        for (int32 k = 0; k < 1200; k++) { A.Rodar(60, 1.f / 60.f, Fixo(2000.)); A.Pos.X = FMath::Min(A.Pos.X, 2000. - Fila[49]); }
        TestTrue(TEXT("o último da fila para em volta do alvo e conta como chegada"), A.Fez(Normal));
        A.Rodar(60, 2.f, Fixo(1900.));
        TestTrue(TEXT("o alvo veio para perto, e quem estava na fila anda"), A.Pos.X > 1830.);
    }
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPercursoPedidosTeste, "Forja.Percurso.Pedidos", ForjaPercurso::Sinais)
bool FPercursoPedidosTeste::RunTest(const FString& Parameters)
{
    using namespace ForjaPercurso;
    const auto Fugindo = [](float T) { return X(1000. + 600. * T); };
    const int32 Taxas[] = {30, 60, 144}, Maximos[] = {14, 7, 4};
    for (int32 k = 0; k < 3; k++)
    {
        FAgente A; A.Rodar(Taxas[k], 10.f, Fugindo);
        TestTrue(TEXT("alvo que foge: no máximo 4 caminhos por segundo"), A.Pedidos.Num() >= 38 && A.Pedidos.Num() <= 40);

        TArray<int32> PorQuadro; PorQuadro.Init(0, Taxas[k] * 5 + 2);
        for (int32 i = 0; i < 100; i++)
        {
            FAgente B; B.P.Comecar(i); B.Rodar(Taxas[k], 5.f, Fugindo);
            for (const float Quando : B.Pedidos) { PorQuadro[FMath::RoundToInt(Quando * Taxas[k])]++; }
        }
        PorQuadro.Sort();
        TestTrue(TEXT("cem agentes não calculam no mesmo quadro"), PorQuadro.Last() <= Maximos[k]);
    }
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPercursoFalhaTeste, "Forja.Percurso.Falhar", ForjaPercurso::Sinais)
bool FPercursoFalhaTeste::RunTest(const FString& Parameters)
{
    using namespace ForjaPercurso;
    const auto Fixo = [](double V) { return [V](float) { return X(V); }; };
    for (const int32 Hz : {30, 60, 144})
    {
        FAgente A; A.Rodar(Hz, 1.f, Fixo(2000.));
        A.bPreso = true; const FVector Onde = A.Pos; float Travou = -1.f;
        for (int32 k = 0; k < Hz * 4; k++)
        {
            A.Pos = Onde + X(10. * FMath::Sin(A.T * 40.)); A.Rodar(Hz, 1.f / Hz, Fixo(2000.)); // vibra 10 cm, sem sair do lugar
            if (Travou < 0.f && A.P.Agora() == E::Travou) { Travou = A.T - 1.f; }
        }
        TestNearlyEqual(TEXT("travado em 1 s sem sair do lugar"), Travou, 1.f, 0.15f);
        TestTrue(TEXT("travado, tenta outro caminho uma vez por segundo"), A.Pedidos.Num() >= 4 && A.Pedidos.Num() <= 5);
        A.bPreso = false; A.Rodar(Hz, 5.f, Fixo(2000.));
        TestTrue(TEXT("solto, volta a andar e chega"), A.P.Agora() == E::Chegou);
    }
    {
        FAgente A; A.Limite = 600.; // o alvo anda no telhado
        A.Rodar(60, 10.f, [](float T) { return X(1000. + 200. * FMath::Sin(3. * T)); });
        TestFalse(TEXT("não diz que chegou a um alvo inalcançável"), A.Fases.Contains(E::Chegou));
        TestTrue(TEXT("avisa que o alvo é inalcançável, no ponto mais próximo"), A.P.Agora() == E::SemAcesso && A.Pos.X >= 540. && A.Pos.X <= 600.);
        TestTrue(TEXT("a busca sem saída não passa de uma por segundo"), A.Pedidos.Num() <= 11);
        A.Limite = 1.e9; A.Rodar(60, 5.f, Fixo(1000.));
        TestTrue(TEXT("abriram a porta, e ele foi"), A.P.Agora() == E::Chegou);
    }
    {
        FAgente A; A.bSemMapa = true; A.Rodar(60, 3.f, Fixo(1000.));
        TestTrue(TEXT("avisa que não há caminho nenhum"), A.P.Agora() == E::SemCaminho);
        A.bSemMapa = false; A.Rodar(60, 5.f, Fixo(1000.));
        TestTrue(TEXT("o navmesh ficou pronto, e ele foi"), A.P.Agora() == E::Chegou);
    }
    return !HasAnyErrors();
}
#endif
