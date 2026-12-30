// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.Partida.
#include "Misc/AutomationTest.h"
#include "BauQueLembra.h"
#include "EstadoDaPartida.h"
#include "PartidaSalva.h"
#include "Serialization/MemoryReader.h"
#include "Serialization/MemoryWriter.h"
#include "VersaoDaPartida.h"

#if WITH_DEV_AUTOMATION_TESTS
namespace
{
    constexpr auto SinaisDaPartida = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;
    const FName NaPraia(TEXT("Praia")), NaCaverna(TEXT("Caverna"));
    const FGuid IdDoBau(1, 2, 3, 4), IdDaPocao(5, 6, 7, 8);
    FAtorSalvo AtorCom(uint8 V) { FAtorSalvo A; A.Campos = {V}; return A; }
    FAtorSalvo AtorNascido(uint8 V) { FAtorSalvo A = AtorCom(V); A.Classe = FSoftClassPath(FString(TEXT("/Script/Engine.Actor"))); return A; }
    int32 ValorSalvo(const FEstadoDaPartida& E, FName Fase, const FGuid& Id) { const FAtorSalvo* A = E.Achar(Fase, Id); return A && A->Campos.Num() == 1 ? A->Campos[0] : -1; }
    FResumoDoSlot ResumoEm(const TCHAR* Slot, int64 Quando) { FResumoDoSlot R; R.Slot = Slot; R.Quando = FDateTime(Quando); return R; }
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FEstadoDaFaseTeste, "Forja.Partida.Estado", SinaisDaPartida)
bool FEstadoDaFaseTeste::RunTest(const FString& Parameters)
{
    FEstadoDaPartida E;
    TestTrue(TEXT("ator que nunca foi visto não tem estado"), E.Achar(NaPraia, IdDoBau) == nullptr);
    E.Guardar(NaPraia, IdDoBau, AtorCom(1));
    E.Guardar(NaPraia, IdDoBau, AtorCom(2));
    TestEqual(TEXT("vale a última foto"), ValorSalvo(E, NaPraia, IdDoBau), 2);
    TestEqual(TEXT("o mesmo identificador em outra fase é outro ator"), ValorSalvo(E, NaCaverna, IdDoBau), -1);

    E.Sumiu(NaPraia, IdDoBau, false);
    E.Guardar(NaPraia, IdDoBau, AtorCom(3)); // o autosave tirou uma foto no mesmo quadro
    const FAtorSalvo* Marca = E.Achar(NaPraia, IdDoBau);
    TestTrue(TEXT("o baú recolhido voltou"), Marca && Marca->bSumiu);
    TestEqual(TEXT("a marca de quem sumiu não guarda os campos"), Marca ? Marca->Campos.Num() : -1, 0);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FNasceuNoJogoTeste, "Forja.Partida.QuemNasceu", SinaisDaPartida)
bool FNasceuNoJogoTeste::RunTest(const FString& Parameters)
{
    FEstadoDaPartida E;
    E.Guardar(NaPraia, IdDoBau, AtorCom(1));
    E.Guardar(NaPraia, IdDaPocao, AtorNascido(2));
    TestTrue(TEXT("só quem nasceu no jogo precisa ser criado de novo"), E.ParaCriar(NaPraia) == TArray<FGuid>{IdDaPocao});
    TestEqual(TEXT("criou na fase errada"), E.ParaCriar(NaCaverna).Num(), 0);
    E.Sumiu(NaPraia, IdDaPocao, true);
    TestEqual(TEXT("a poção bebida foi criada de novo"), E.ParaCriar(NaPraia).Num(), 0);
    for (uint32 k = 1; k <= 1000; k++) { E.Guardar(NaPraia, FGuid(9, 9, 9, k), AtorNascido(1)); E.Sumiu(NaPraia, FGuid(9, 9, 9, k), true); }
    TestEqual(TEXT("o save cresce com o que já foi gasto"), E.Fases.FindRef(NaPraia).Atores.Num(), 1);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FFilaTeste, "Forja.Partida.Fila", SinaisDaPartida)
bool FFilaTeste::RunTest(const FString& Parameters)
{
    FFilaDeGravacao F;
    TestTrue(TEXT("a primeira grava já"), F.Pedir());
    TestFalse(TEXT("duas gravações ao mesmo tempo"), F.Pedir());
    TestFalse(TEXT("duas gravações ao mesmo tempo"), F.Pedir());
    TestTrue(TEXT("o pedido do meio se perdeu"), F.Terminar());
    TestTrue(TEXT("depois da primeira, dá para gravar de novo"), F.Pedir());
    TestFalse(TEXT("gravou de novo sem ninguém pedir"), F.Terminar());
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FVersaoTeste, "Forja.Partida.Versao", SinaisDaPartida)
bool FVersaoTeste::RunTest(const FString& Parameters)
{
    TestEqual(TEXT("a versão atual é a última da lista"), int32(FVersaoDaPartida::Atual), int32(FVersaoDaPartida::MoedasSoltas));
    TArray<uint8> Bytes;
    { FMemoryWriter Ar(Bytes, true); int32 Moedas = 3; Ar << Moedas; }
    for (const int32 Versao : {1, 2})
    {
        FMemoryReader Ar(Bytes, true);
        Ar.SetCustomVersion(FVersaoDaPartida::GUID, Versao, TEXT("Partida"));
        int32 Moedas = 0; Ar << Moedas;
        TestEqual(TEXT("moedas lidas de cada versão"), ABauQueLembra::MoedasDeHoje(Moedas, Ar.CustomVer(FVersaoDaPartida::GUID)), Versao == 1 ? 30 : 3);
    }
    FMemoryWriter Hoje(Bytes, true);
    Hoje.UsingCustomVersion(FVersaoDaPartida::GUID);
    TestEqual(TEXT("quem grava usa a versão registrada"), Hoje.CustomVer(FVersaoDaPartida::GUID), int32(FVersaoDaPartida::Atual));
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FSlotsTeste, "Forja.Partida.Slots", SinaisDaPartida)
bool FSlotsTeste::RunTest(const FString& Parameters)
{
    TArray<FResumoDoSlot> L;
    UListaDeSaves::Anotar(L, ResumoEm(TEXT("um"), 100));
    UListaDeSaves::Anotar(L, ResumoEm(TEXT("dois"), 300));
    UListaDeSaves::Anotar(L, ResumoEm(TEXT("tres"), 200));
    TestTrue(TEXT("Continuar abre o mais novo"), L[0].Slot == TEXT("dois"));
    UListaDeSaves::Anotar(L, ResumoEm(TEXT("um"), 400));
    TestTrue(TEXT("Continuar abre o mais novo"), L[0].Slot == TEXT("um"));
    TestEqual(TEXT("o mesmo slot apareceu duas vezes"), L.Num(), 3);
    UListaDeSaves::Esquecer(L, TEXT("um"));
    TestTrue(TEXT("apagar um slot leva só ele"), L.Num() == 2 && L[0].Slot == TEXT("dois"));
    return !HasAnyErrors();
}
#endif
