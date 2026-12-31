// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.Piscina.
#include "Misc/AutomationTest.h"
#include "Emprestimos.h"

#if WITH_DEV_AUTOMATION_TESTS
namespace ForjaPiscina // com nome, e não anônimo: a Unreal junta vários .cpp em um só, e dois "Sinais" anônimos colidem
{
    constexpr auto Sinais = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;

    /** 600 faíscas por segundo, com 0,5 s de vida, por 5 s de jogo. */
    FEmprestimos Faiscas(int32 Hz, int32 Tamanho, EFaltaNaPiscina Falta)
    {
        FEmprestimos P; P.Comecar(Tamanho, Falta);
        struct FViva { int32 Vaga, Vez, Vence; };
        TArray<FViva> Vivas;
        for (int32 Quadro = 0; Quadro < Hz * 5; Quadro++)
        {
            for (int32 i = Vivas.Num() - 1; i >= 0; i--)
            {
                if (Vivas[i].Vence > Quadro) { continue; }
                if (P.Vale(Vivas[i].Vaga, Vivas[i].Vez)) { P.Devolver(Vivas[i].Vaga); }
                Vivas.RemoveAtSwap(i);
            }
            for (int32 i = 0; i < 600 / Hz; i++)
            {
                const int32 Vaga = P.Pegar();
                if (Vaga != INDEX_NONE) { Vivas.Add({Vaga, P.Vez(Vaga), Quadro + Hz / 2}); }
            }
        }
        return P;
    }
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPiscinaTamanhoTeste, "Forja.Piscina.Tamanho", ForjaPiscina::Sinais)
bool FPiscinaTamanhoTeste::RunTest(const FString& Parameters)
{
    using namespace ForjaPiscina;
    const int32 Tamanho = FEmprestimos::TamanhoPara(600.f, 0.5f);
    TestEqual(TEXT("300 vivos mais 20% dão 360"), Tamanho, 360);
    for (const int32 Hz : {30, 60, 120})
    {
        const FEmprestimos P = Faiscas(Hz, Tamanho, EFaltaNaPiscina::Crescer);
        TestEqual(TEXT("o pico é de 300 em qualquer taxa"), P.PicoDeUso(), 300);
        TestEqual(TEXT("com o tamanho certo, não falta"), P.NumFaltas(), 0);
        TestEqual(TEXT("com o tamanho certo, nada nasce em jogo"), P.Criadas(), 360);
    }
    const FEmprestimos Pequena = Faiscas(60, 100, EFaltaNaPiscina::Crescer);
    TestEqual(TEXT("cresce até o pico"), Pequena.Criadas(), 300);
    TestTrue(TEXT("conta as faltas"), Pequena.NumFaltas() > 0);
    TestEqual(TEXT("sugere o tamanho depois de jogar"), Pequena.TamanhoSugerido(), 360);

    for (const EFaltaNaPiscina Falta : {EFaltaNaPiscina::Recusar, EFaltaNaPiscina::ReciclarMaisAntigo})
    {
        FEmprestimos P = Faiscas(60, 100, Falta);
        TestTrue(TEXT("quem não cresce fica no limite"), P.Criadas() == 100 && P.PicoDeUso() == 100);
        while (P.EmUso() < 100) { P.Pegar(); }
        TestTrue(TEXT("recusar não devolve vaga, e reciclar sempre devolve"), (P.Pegar() == INDEX_NONE) == (Falta == EFaltaNaPiscina::Recusar));
    }
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPiscinaDevolucaoTeste, "Forja.Piscina.Devolucao", ForjaPiscina::Sinais)
bool FPiscinaDevolucaoTeste::RunTest(const FString& Parameters)
{
    FEmprestimos P; P.Comecar(3, EFaltaNaPiscina::ReciclarMaisAntigo);
    const int32 A = P.Pegar(), B = P.Pegar(), C = P.Pegar();
    P.Devolver(A);
    TestEqual(TEXT("a que voltou por último sai primeiro"), P.Pegar(), A); // e agora é a mais nova
    TestEqual(TEXT("recicla quem saiu há mais tempo"), P.Pegar(), B);
    TestEqual(TEXT("recicla quem saiu há mais tempo"), P.Pegar(), C);
    TestEqual(TEXT("recicla quem saiu há mais tempo"), P.Pegar(), A);

    P.Comecar(1, EFaltaNaPiscina::ReciclarMaisAntigo); // cheia: a bala bate, e o dano dispara um revide
    const int32 Batendo = P.Pegar(); P.Prender(Batendo);
    const int32 Revide = P.Pegar(), VezDoRevide = P.Vez(Revide);
    P.Devolver(Batendo);
    TestTrue(TEXT("o revide não leva a bala que está batendo"), Revide != Batendo && P.Vale(Revide, VezDoRevide));
    P.Comecar(2, EFaltaNaPiscina::ReciclarMaisAntigo);
    P.Prender(P.Pegar()); P.Devolver(0); P.Pegar(); P.Pegar();
    TestEqual(TEXT("devolvida, a vaga deixa de estar presa"), P.Pegar(), 0);

    P.Comecar(10, EFaltaNaPiscina::Crescer);
    for (int32 i = 0; i < 5; i++) { P.Pegar(); }
    for (int32 i = 0; i < 4; i++) { P.Devolver(i); }
    TestTrue(TEXT("pegar 5, devolver 4 e pegar 1"), P.Pegar() != INDEX_NONE && P.EmUso() == 2);
    TestEqual(TEXT("o pico não desce quando as balas voltam"), P.PicoDeUso(), 5);

    P.Comecar(2, EFaltaNaPiscina::Crescer);
    const int32 Bala = P.Pegar();
    TestTrue(TEXT("a primeira devolução vale"), P.Devolver(Bala));
    TestFalse(TEXT("a segunda devolução é ignorada"), P.Devolver(Bala));
    const int32 Uma = P.Pegar(), Outra = P.Pegar();
    TestTrue(TEXT("o mesmo objeto não sai para dois donos"), Uma != Outra && P.EmUso() == 2);
    TestFalse(TEXT("vaga que não existe é ignorada"), P.Devolver(INDEX_NONE));

    P.Comecar(1, EFaltaNaPiscina::Crescer);
    const int32 Inimigo = P.Pegar(), Vez = P.Vez(Inimigo);
    TestTrue(TEXT("vivo, a referência vale"), P.Vale(Inimigo, Vez));
    P.Devolver(Inimigo);
    TestFalse(TEXT("guardado, a referência não vale"), P.Vale(Inimigo, Vez));
    TestTrue(TEXT("renascido como outro, a referência velha não vale"), P.Pegar() == Inimigo && !P.Vale(Inimigo, Vez));
    return !HasAnyErrors();
}
#endif
