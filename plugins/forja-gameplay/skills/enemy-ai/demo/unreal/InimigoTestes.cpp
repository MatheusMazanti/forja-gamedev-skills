// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.Inimigo.
#include "Misc/AutomationTest.h"
#include "CerebroDoInimigo.h"

#if WITH_DEV_AUTOMATION_TESTS
namespace ForjaInimigo // com nome, e não anônimo: a Unreal junta vários .cpp em um só, e dois "Sinais" anônimos colidem
{
    using E = EEstadoDoInimigo;
    constexpr auto Sinais = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;
    const FVector Posto(700., -400., 0.); // longe da origem, para um eixo trocado aparecer

    FVector Em(double Dx, double Dy) { return Posto + FVector(Dx, Dy, 0.); }
    FVector Girado(double D, double Graus) { const double R = FMath::DegreesToRadians(Graus); return Em(D * FMath::Cos(R), D * FMath::Sin(R)); }
    float Longe(const FVector& A, const FVector& B) { return static_cast<float>(FVector::Dist(A, B)); }

    /** Faz o papel do AIController em um chão vazio: anda em linha reta até o destino e olha para onde anda. Começa olhando para +X. */
    struct FCorpo
    {
        FCerebroDoInimigo C;
        FVezDeAtacar Propria;
        TArray<E> Eventos;
        FVector Pos = FVector::ZeroVector, Frente = FVector::ForwardVector;
        int32 Acertos = 0, Vistas = 0;
        bool bPreso = false;

        FCorpo() = default;
        FCorpo(const FCorpo&) = delete; // o cérebro guarda o endereço da vez
        void Nascer(const FVector& Onde, FVezDeAtacar* Vez = nullptr, const TArray<FVector>& Rota = {})
        {
            Pos = Onde; Frente = FVector::ForwardVector; Eventos.Empty(); Acertos = Vistas = 0; bPreso = false;
            C.Comecar(FAjusteDoInimigo(), Vez ? *Vez : Propria, Rota.IsEmpty() ? TArray<FVector>({Onde}) : Rota);
        }
        void Anotar() { if (C.Trocas() != Vistas) { Vistas = C.Trocas(); Eventos.Add(C.Estado()); } }
        void Passo(const FVector& Jogador, bool bParede = false, float Dt = 1.f / 60.f)
        {
            Anotar(); // o que mudou fora do passo: Ferir, Atordoar, Morrer
            FSentidosDoInimigo S;
            S.Posicao = Pos; S.Frente = Frente; S.Jogador = Jogador; S.bParede = bParede; S.bChegou = FVector::Dist(Pos, C.Destino()) < 20.;
            C.Passo(S, Dt);
            Anotar();
            Acertos += C.Acertou() ? 1 : 0;
            const FVector Rumo = C.Destino() - Pos;
            if (C.Encara()) { Frente = C.Frente(); }
            else if (!bPreso && C.Velocidade() > 0.f && Rumo.Size() > 0.1) { Frente = Rumo.GetSafeNormal(); Pos += Rumo.GetClampedToMaxSize(C.Velocidade() * Dt); }
        }
        void Rodar(const FVector& Jogador, float Segundos, bool bParede = false) { for (int32 k = 0; k < FMath::RoundToInt(Segundos * 60.f); k++) { Passo(Jogador, bParede); } }
        /** Roda até entrar no estado e devolve quantos segundos levou; 60 s é "não chegou". */
        float Ate(E Estado, const FVector& Jogador, int32 Hz = 60, bool bParede = false)
        {
            int32 k = 0;
            for (; k < Hz * 60 && C.Estado() != Estado; k++) { Passo(Jogador, bParede, 1.f / Hz); }
            return static_cast<float>(k) / Hz;
        }
        bool Viu(const FVector& Onde, bool bParede = false) { Nascer(Posto); Rodar(Onde, 3.f, bParede); return Eventos.Num() > 0; }
        /** Quantos golpes pega quem sai de um lugar para outro durante o aviso. */
        int32 Golpe(const FVector& NoAviso, const FVector& Depois, bool bParede = false) { Nascer(Posto); Ate(E::Aviso, NoAviso); Ate(E::Descanso, Depois, 60, bParede); return Acertos; }
    };

    /** Um grupo em fila diante do jogador, com a mesma vez. */
    struct FFila
    {
        FVezDeAtacar Vez;
        TArray<TUniquePtr<FCorpo>> Todos;
        const FVector Jogador = Em(200., 0.);

        explicit FFila(int32 Quantos) { for (int32 k = 0; k < Quantos; k++) { Todos.Add(MakeUnique<FCorpo>()); Todos.Last()->Nascer(Em(0., (k - (Quantos - 1) / 2.) * 40.), &Vez); } }
        int32 Atacando() const { int32 N = 0; for (const TUniquePtr<FCorpo>& i : Todos) { N += i->C.Estado() == E::Aviso || i->C.Estado() == E::Golpe ? 1 : 0; } return N; }
        /** Roda todos por alguns passos e devolve quantos chegaram a atacar juntos. */
        int32 Rodar(int32 Passos) { int32 Maior = 0; for (int32 k = 0; k < Passos; k++) { for (const TUniquePtr<FCorpo>& i : Todos) { i->Passo(Jogador); } Maior = FMath::Max(Maior, Atacando()); } return Maior; }
    };
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FInimigoNotaTeste, "Forja.Inimigo.Notar", ForjaInimigo::Sinais)
bool FInimigoNotaTeste::RunTest(const FString& Parameters)
{
    using namespace ForjaInimigo;
    FCorpo i;
    for (const int32 Hz : {30, 60, 144})
    {
        i.Nascer(Posto);
        TestNearlyEqual(TEXT("segundos para notar a 10 m"), i.Ate(E::Perseguir, Em(1000., 0.), Hz), 0.6f, 1.6f / Hz);
        i.Nascer(Posto);
        TestNearlyEqual(TEXT("segundos para notar a 5 m"), i.Ate(E::Perseguir, Em(500., 0.), Hz), 0.375f, 1.6f / Hz);
    }
    i.Nascer(Posto);
    i.Rodar(Em(1000., 0.), 0.5f); i.Rodar(Em(1000., 0.), 0.4f, true);
    TestNearlyEqual(TEXT("o medidor de percepção desce pela metade da velocidade"), i.C.Alerta(), 0.5f / 0.6f - 0.2f, 0.02f);
    i.Rodar(Em(1000., 0.), 0.3f);
    TestTrue(TEXT("o medidor de percepção não recomeça do zero"), i.C.Estado() == E::Perseguir);

    for (const double Graus : {50., -50.}) { TestTrue(TEXT("vê dentro do cone de 110°"), i.Viu(Girado(600., Graus))); }
    for (const double Graus : {60., -60., 180.}) { TestFalse(TEXT("não vê fora do cone de 110°"), i.Viu(Girado(600., Graus))); }
    TestTrue(TEXT("vê a 11,9 m"), i.Viu(Em(1190., 0.)));
    TestFalse(TEXT("não vê a 12,1 m"), i.Viu(Em(1210., 0.)));
    TestTrue(TEXT("percebe quem está a 2 m, nas costas"), i.Viu(Em(-200., 0.)));
    TestFalse(TEXT("não vê através da parede"), i.Viu(Em(800., 0.), true) || i.Viu(Em(150., 0.), true));
    TestFalse(TEXT("não vê quem está 13 m acima"), i.Viu(Em(100., 0.) + FVector(0., 0., 1300.)));
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FInimigoPersegueTeste, "Forja.Inimigo.Perseguir", ForjaInimigo::Sinais)
bool FInimigoPersegueTeste::RunTest(const FString& Parameters)
{
    using namespace ForjaInimigo;
    const FVector Visto = Em(600., 0.), Sumido = Em(600., 900.);
    FCorpo i; i.Nascer(Posto);
    i.Rodar(Em(1100., -400.), 1.f);
    const float Antes = Longe(i.Pos, Em(1100., -400.)); i.Rodar(Em(1100., -400.), 1.f);
    TestNearlyEqual(TEXT("persegue a 4 m/s"), Antes - Longe(i.Pos, Em(1100., -400.)), 400.f, 5.f);

    i.Nascer(Posto); i.Rodar(Visto, 1.f);
    TestNearlyEqual(TEXT("para de perseguir quem sumiu depois de 3 s"), i.Ate(E::Procurar, Sumido, 60, true), 3.f, 0.05f);
    TestTrue(TEXT("vai até onde viu o jogador por último"), Longe(i.Pos, Visto) < 5.f);
    TestNearlyEqual(TEXT("procura por 4 s"), i.Ate(E::Patrulha, Sumido, 60, true), 4.f, 0.05f);
    TestTrue(TEXT("procura onde viu o jogador"), Longe(i.Pos, Visto) < 5.f);
    i.Rodar(Sumido, 5.f, true); // 6 m a 1,5 m/s
    TestTrue(TEXT("volta para o posto"), Longe(i.Pos, Posto) < 5.f);
    TestTrue(TEXT("volta a olhar para o lado que vigiava"), i.Frente.Equals(FVector::ForwardVector, 0.01));
    i.Rodar(Visto, 10.f, true);
    TestTrue(TEXT("de volta ao posto, vê o jogador passar na frente"), i.Ate(E::Perseguir, Em(1000., 0.)) < 0.7f);

    i.Nascer(Posto); i.Rodar(Visto, 1.f);
    for (int32 k = 0; k < 3; k++) { i.Rodar(Visto, 2.f, true); i.Rodar(Visto, 0.1f); }
    TestFalse(TEXT("não desiste de quem ele viu há menos de 3 s"), i.Eventos.Contains(E::Procurar));
    i.Ate(E::Procurar, Sumido, 60, true); i.Rodar(Sumido, 1.f, true); i.Rodar(Em(1100., 0.), 0.2f);
    TestTrue(TEXT("para achar de novo, precisa notar"), i.C.Estado() == E::Procurar);
    i.Rodar(Em(1100., 0.), 0.5f);
    TestTrue(TEXT("viu o jogador durante a procura e foi atrás"), i.C.Estado() == E::Perseguir);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FInimigoFeridoTeste, "Forja.Inimigo.Ferido", ForjaInimigo::Sinais)
bool FInimigoFeridoTeste::RunTest(const FString& Parameters)
{
    using namespace ForjaInimigo;
    const FVector Costas = Em(-800., 0.), Perto = Em(150., 0.);
    FCorpo i; i.Nascer(Posto);
    i.C.Ferir(Costas);
    TestTrue(TEXT("atingido pelas costas, reage"), i.C.Estado() == E::Perseguir);
    TestNearlyEqual(TEXT("desiste de quem atirou e sumiu"), i.Ate(E::Procurar, Em(-800., 2000.)), 3.f, 0.05f);
    TestTrue(TEXT("vai ao lugar de onde veio o tiro"), Longe(i.Pos, Costas) < 5.f);

    i.Nascer(Posto); i.C.Ferir(Costas); i.C.Atordoar(1.f); i.Rodar(Costas, 1.1f);
    TestTrue(TEXT("o golpe forte pelas costas não o devolve à patrulha"), i.C.Estado() == E::Perseguir);

    i.Nascer(Posto); i.Ate(E::Aviso, Perto); i.C.Ferir(Perto);
    TestTrue(TEXT("dano comum não interrompe o golpe dele"), i.C.Estado() == E::Aviso);
    i.C.Morrer(); i.C.Ferir(Perto);
    TestTrue(TEXT("dano não ressuscita o morto"), i.C.Estado() == E::Morto);

    i.Nascer(Posto); i.Ate(E::Aviso, Perto); i.C.Atordoar(1.f);
    TestEqual(TEXT("atordoado, fica parado"), i.C.Velocidade(), 0.f);
    i.Rodar(Perto, 0.9f);
    TestTrue(TEXT("atordoar interrompe o golpe e devolve a vez"), i.Acertos == 0 && i.Propria.Ocupadas() == 0);
    i.Rodar(Perto, 1.5f);
    TestEqual(TEXT("volta do atordoamento e ataca"), i.Acertos, 1);

    i.Nascer(Posto); i.Rodar(Em(600., 0.), 0.3f); i.C.Atordoar(4.f); // mais que os 3 s de memória: ele vai direto para a procura
    i.Ate(E::Procurar, Em(600., 900.), 60, true); i.Ate(E::Patrulha, Em(600., 900.), 60, true);
    TestTrue(TEXT("depois de um atordoamento longo, procura onde viu o jogador"), Longe(i.Pos, Em(600., 0.)) < 20.f);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FInimigoPatrulhaTeste, "Forja.Inimigo.Patrulha", ForjaInimigo::Sinais)
bool FInimigoPatrulhaTeste::RunTest(const FString& Parameters)
{
    using namespace ForjaInimigo;
    const FVector Longinquo = Em(0., 10000.);
    FCorpo i; i.Nascer(Posto, nullptr, {Posto, Em(300., 0.), Em(300., 300.)});
    i.Rodar(Longinquo, 1.9f); TestTrue(TEXT("espera 2 s no ponto"), i.Pos == Posto);
    i.Rodar(Longinquo, 2.f); TestTrue(TEXT("anda a 1,5 m/s até o segundo ponto"), Longe(i.Pos, Em(285., 0.)) < 15.f);
    i.Rodar(Longinquo, 4.3f); TestTrue(TEXT("vai ao terceiro ponto"), Longe(i.Pos, Em(300., 300.)) < 30.f);
    i.Rodar(Longinquo, 4.8f); TestTrue(TEXT("fecha a volta"), Longe(i.Pos, Posto) < 30.f);

    i.Nascer(Posto, nullptr, {Em(500., 0.), Em(0., 500.)}); i.bPreso = true;
    i.Rodar(Longinquo, 29.f); TestTrue(TEXT("tenta o ponto por 30 s"), i.C.Destino() == Em(500., 0.));
    i.Rodar(Longinquo, 2.f); TestTrue(TEXT("não fica preso em um ponto sem acesso"), i.C.Destino() == Em(0., 500.));
    i.Nascer(Posto); i.Rodar(Em(600., 0.), 1.f); i.bPreso = true; i.Pos = Posto;
    i.Rodar(Em(600., 900.), 32.f, true); TestTrue(TEXT("procura por até 30 s o lugar sem acesso"), i.C.Estado() == E::Procurar);
    i.Rodar(Em(600., 900.), 2.f, true); TestTrue(TEXT("não fica preso na procura"), i.C.Estado() == E::Patrulha);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FInimigoGolpeTeste, "Forja.Inimigo.Golpe", ForjaInimigo::Sinais)
bool FInimigoGolpeTeste::RunTest(const FString& Parameters)
{
    using namespace ForjaInimigo;
    const FVector Perto = Em(150., 0.);
    FCorpo i;
    for (const int32 Hz : {30, 60, 144})
    {
        i.Nascer(Posto); i.Ate(E::Aviso, Perto, Hz);
        TestNearlyEqual(TEXT("0,45 s de aviso"), i.Ate(E::Golpe, Perto, Hz), 0.45f, 1.1f / Hz);
        TestNearlyEqual(TEXT("0,15 s de golpe"), i.Ate(E::Descanso, Perto, Hz), 0.15f, 1.1f / Hz);
        TestEqual(TEXT("quem fica parado leva o golpe"), i.Acertos, 1);
        TestNearlyEqual(TEXT("0,9 s de descanso"), i.Ate(E::Perseguir, Perto, Hz), 0.9f, 1.1f / Hz);
    }
    for (const double Graus : {0., 58.}) { TestEqual(TEXT("dentro do arco de 120°, o golpe pega"), i.Golpe(Perto, Girado(150., Graus)), 1); }
    for (const double Graus : {62., 135., 180.}) { TestEqual(TEXT("fora do arco de 120°, o golpe não pega"), i.Golpe(Perto, Girado(150., Graus)), 0); }
    TestEqual(TEXT("recuar para 1,9 m ainda leva"), i.Golpe(Em(170., 0.), Em(190., 0.)), 1);
    TestEqual(TEXT("recuar para 2,1 m salva"), i.Golpe(Em(170., 0.), Em(210., 0.)), 0);
    TestEqual(TEXT("o golpe não atravessa a parede"), i.Golpe(Perto, Perto, true), 0);
    TestEqual(TEXT("vira-se antes para quem está nas costas"), i.Golpe(Em(-150., 0.), Em(-150., 0.)), 1);

    for (const double Rapidez : {200., 300.}) // o jogador anda em círculo a 1,5 m
    {
        i.Nascer(Posto);
        for (int32 k = 0; k < 3600; k++) { i.Passo(Girado(150., FMath::RadiansToDegrees(Rapidez / 150. * k / 60.))); }
        int32 Golpes = 0;
        for (const E Evento : i.Eventos) { Golpes += Evento == E::Golpe ? 1 : 0; }
        TestTrue(TEXT("não perde de vista quem anda em volta dele"), Golpes > 30);
        TestEqual(TEXT("em círculo, a 2 m/s leva todos os golpes e a 3 m/s nenhum"), i.Acertos, Rapidez < 250. ? Golpes : 0);
    }
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FInimigoVezTeste, "Forja.Inimigo.Vez", ForjaInimigo::Sinais)
bool FInimigoVezTeste::RunTest(const FString& Parameters)
{
    using namespace ForjaInimigo;
    {
        FFila G(6);
        TestEqual(TEXT("no máximo 2 atacam juntos"), G.Rodar(900), 2);
        int32 Bateram = 0;
        for (const TUniquePtr<FCorpo>& i : G.Todos) { Bateram += i->Acertos > 0 ? 1 : 0; }
        TestTrue(TEXT("a vez circula no grupo"), Bateram >= 3);
    }
    {
        FFila G(6); // quatro morrem, um atrás do outro, sempre durante o aviso
        int32 Mortos = 0, SemNinguem = 0;
        for (int32 k = 0; k < 1200; k++)
        {
            for (const TUniquePtr<FCorpo>& i : G.Todos) { if (Mortos < 4 && i->C.Estado() == E::Aviso) { i->C.Morrer(); Mortos++; break; } }
            G.Rodar(1);
            SemNinguem += Mortos > 0 && Mortos < 4 && G.Atacando() == 0 ? 1 : 0;
        }
        TestTrue(TEXT("quem morre no aviso devolve a vez no mesmo passo"), Mortos == 4 && SemNinguem == 0);
        for (const TUniquePtr<FCorpo>& i : G.Todos) { TestTrue(TEXT("os vivos seguem atacando, e o morto não acerta"), i->C.Estado() == E::Morto ? i->Acertos == 0 : i->Acertos > 3); }
    }
    {
        FVezDeAtacar Uma(1); // um dono some sem avisar ninguém
        const FVector Perto = Em(150., 0.);
        FCorpo Dono, Outro; Dono.Nascer(Posto, &Uma); Outro.Nascer(Em(0., 40.), &Uma);
        while (Dono.C.Estado() != E::Aviso) { Dono.Passo(Perto); Outro.Passo(Perto); }
        for (int32 k = 0; k < 33; k++) { Dono.Passo(Perto); Outro.Passo(Perto); } // 0,55 s: mais que a validade, e o dono ainda está no golpe
        TestTrue(TEXT("não toma a vez de quem ainda está agindo"), Outro.C.Estado() == E::Perseguir);
        TestNearlyEqual(TEXT("a vez de quem sumiu vence em 0,5 s"), Outro.Ate(E::Aviso, Perto), 0.5f, 0.05f);
    }
    {
        FFila G(4); // dois congelam no meio do aviso, perdem a vez e voltam
        while (G.Atacando() < 2) { G.Rodar(1); }
        TArray<FCorpo*> Ativos;
        for (const TUniquePtr<FCorpo>& i : G.Todos) { if (i->C.Estado() != E::Aviso) { Ativos.Add(&*i); } }
        for (int32 k = 0; k < 60; k++) { for (FCorpo* i : Ativos) { i->Passo(G.Jogador); } }
        TestTrue(TEXT("quem parou no meio do aviso volta para a fila"), Ativos.Num() == 2 && G.Rodar(300) == 2);
    }
    for (const float Validade : {0.5f, 1.f}) // um passo a cada 0,6 s
    {
        FVezDeAtacar Vez(2, Validade);
        TArray<TUniquePtr<FCorpo>> Grupo;
        for (int32 k = 0; k < 6; k++) { Grupo.Add(MakeUnique<FCorpo>()); Grupo.Last()->Nascer(Em(0., k * 30.), &Vez); }
        for (int32 k = 0; k < 100; k++) { for (const TUniquePtr<FCorpo>& i : Grupo) { i->Passo(Em(140., 75.), false, 0.6f); } }
        bool bTodos = true;
        for (const TUniquePtr<FCorpo>& i : Grupo) { bTodos = bTodos && i->Acertos > 0; }
        TestEqual(TEXT("com passo raro, a validade precisa ser maior que o intervalo"), bTodos, Validade > 0.6f);
    }
    return !HasAnyErrors();
}
#endif
