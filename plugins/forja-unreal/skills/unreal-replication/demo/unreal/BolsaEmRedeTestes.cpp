// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.Rede.Bolsa.
#include "Misc/AutomationTest.h"
#include "BolsaEmRede.h"

#if WITH_DEV_AUTOMATION_TESTS
namespace
{
    constexpr auto SinaisDaBolsa = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;
    const FName Flecha(TEXT("Flecha")), Pocao(TEXT("Pocao"));

    int32 QuantosNaBolsa(const FListaDaBolsa& L, FName Tipo) { int32 N = 0; for (const FItemDaBolsa& I : L.Todos()) { N += I.Tipo == Tipo ? I.Quantos : 0; } return N; }

    /** O que a rede enxerga: a cópia do cliente só muda onde o item foi marcado. Devolve se as duas ficaram iguais. */
    struct FClienteDaBolsa
    {
        TArray<FItemDaBolsa> Copia; int32 Chave = 0;
        bool Receber(const FListaDaBolsa& L)
        {
            if (L.ArrayReplicationKey != Chave) // nada marcado: nada viaja
            {
                Chave = L.ArrayReplicationKey;
                Copia.RemoveAll([&L](const FItemDaBolsa& V) { return !L.Todos().ContainsByPredicate([&V](const FItemDaBolsa& N) { return N.ReplicationID == V.ReplicationID; }); });
                for (const FItemDaBolsa& N : L.Todos())
                {
                    FItemDaBolsa* V = Copia.FindByPredicate([&N](const FItemDaBolsa& X) { return X.ReplicationID == N.ReplicationID; });
                    if (!V) { V = &Copia[Copia.Add(FItemDaBolsa())]; *V = N; V->ReplicationID = N.ReplicationID; V->ReplicationKey = N.ReplicationKey; }
                    else if (V->ReplicationKey != N.ReplicationKey) { V->Tipo = N.Tipo; V->Quantos = N.Quantos; V->Casa = N.Casa; V->ReplicationKey = N.ReplicationKey; }
                }
            }
            bool bIguais = Copia.Num() == L.Todos().Num();
            for (const FItemDaBolsa& N : L.Todos())
            {
                const FItemDaBolsa* V = Copia.FindByPredicate([&N](const FItemDaBolsa& X) { return X.Casa == N.Casa; });
                bIguais = bIguais && V && V->Tipo == N.Tipo && V->Quantos == N.Quantos;
            }
            return bIguais;
        }
    };
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FContaDaBolsaTeste, "Forja.Rede.Bolsa.Conta", SinaisDaBolsa)
bool FContaDaBolsaTeste::RunTest(const FString& Parameters)
{
    FListaDaBolsa L;
    TestEqual(TEXT("cabem 45 flechas em pilhas de 20"), L.Guardar(Flecha, 45, 20, 3), 0);
    TestEqual(TEXT("ocupam três casas"), L.Todos().Num(), 3);
    TestEqual(TEXT("completa a pilha antes de abrir outra, e devolve o que não coube"), L.Guardar(Flecha, 20, 20, 3), 5);
    TestEqual(TEXT("bolsa cheia não aceita outro tipo"), L.Guardar(Pocao, 1, 20, 3), 1);
    TestEqual(TEXT("tirar mais do que tem dá só o que tem"), L.Tirar(1, 99), 20);
    TestEqual(TEXT("a casa vazia some"), L.Todos().Num(), 2);
    TestEqual(TEXT("largar quantidade negativa não tira nada"), L.Tirar(0, -5), 0);
    TestEqual(TEXT("nem cria itens"), QuantosNaBolsa(L, Flecha), 40);
    TestEqual(TEXT("casa que não existe não derruba o servidor"), L.Tirar(77, 1), 0);
    L.Guardar(Pocao, 1, 20, 3);
    TestTrue(TEXT("a casa livre é reaproveitada"), L.Na(1) && L.Na(1)->Tipo == Pocao);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMarcasDaBolsaTeste, "Forja.Rede.Bolsa.Marcas", SinaisDaBolsa)
bool FMarcasDaBolsaTeste::RunTest(const FString& Parameters)
{
    FListaDaBolsa L; FClienteDaBolsa Cliente; const FRandomStream Sorte(11); int32 Fora = 0, Entrou = 0, Saiu = 0;
    for (int32 i = 0; i < 2000; i++)
    {
        const int32 N = Sorte.RandRange(1, 30);
        if (Sorte.FRand() < 0.5f) { Entrou += N - L.Guardar(Sorte.FRand() < 0.5f ? Flecha : Pocao, N, 20, 6); } else { Saiu += L.Tirar(Sorte.RandRange(0, 5), N); }
        Fora += Cliente.Receber(L) ? 0 : 1;
    }
    TestEqual(TEXT("em 2.000 mudanças, o cliente nunca fica diferente: tudo foi marcado"), Fora, 0);
    TestEqual(TEXT("nada foi criado nem sumiu"), QuantosNaBolsa(L, Flecha) + QuantosNaBolsa(L, Pocao), Entrou - Saiu);

    FListaDaBolsa Nova; Nova.Guardar(Pocao, 3, 20, 6); Nova.CopiarDe(L);
    TestTrue(TEXT("na fase nova a bolsa é a mesma, e chega inteira a quem tinha outra"), FClienteDaBolsa().Receber(Nova) && Nova.Todos().Num() == L.Todos().Num() && QuantosNaBolsa(Nova, Flecha) == QuantosNaBolsa(L, Flecha));
    TestTrue(TEXT("cada item copiado tem número próprio para a rede"), !Nova.Todos().ContainsByPredicate([](const FItemDaBolsa& I) { return I.ReplicationID == INDEX_NONE; }));
    return !HasAnyErrors();
}
#endif
