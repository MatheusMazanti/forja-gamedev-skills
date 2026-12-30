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

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FSalaRepetidaTeste, "Forja.Partida.Sala", SinaisDaPartida)
bool FSalaRepetidaTeste::RunTest(const FString& Parameters)
{
    const auto Sala = [](double X, double Y, double Z, double Giro) { return FTransform(FRotator(0.f, Giro, 0.f), FVector(X, Y, Z)); };
    TestTrue(TEXT("nível posto na origem, como a célula do World Partition, não muda o identificador"), IdNaSala(IdDoBau, Sala(0, 0, 0, 0)) == IdDoBau);
    TArray<FGuid> Vistos;
    for (const FGuid& Id : {IdDoBau, IdDaPocao}) { for (const FTransform& S : {Sala(0, 0, 0, 0), Sala(2000, 0, 0, 0), Sala(0, 2000, 0, 0), Sala(0, 0, 400, 0), Sala(-2000, 0, 0, 0), Sala(2000, 0, 0, 90)}) { Vistos.AddUnique(IdNaSala(Id, S)); } }
    TestEqual(TEXT("dois baús iguais em seis cópias da sala são doze"), Vistos.Num(), 12);
    TestTrue(TEXT("a mesma sala, aberta de novo, é a mesma"), IdNaSala(IdDoBau, Sala(2000, 0, 0, 90)) == IdNaSala(IdDoBau, Sala(2000.0001, 0, 0, 90)));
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
    FFilaDoDisco F;
    bool bTudoCerto = false;
    TestFalse(TEXT("fila vazia não avisa nada"), F.Comecar() || F.Acabou(bTudoCerto));
    int32 AoMesmoTempo = 0;
    for (int32 i = 0; i < 20; i++) { F.Pedir(EPassoDoDisco::Gravar, TEXT("um")); AoMesmoTempo += F.Comecar() ? 1 : 0; } // 20 cliques em um segundo, com o disco parado no primeiro
    TestEqual(TEXT("duas gravações ao mesmo tempo"), AoMesmoTempo, 1);
    TestTrue(TEXT("com o disco ocupado, o pedido precisa levar uma cópia"), F.Ocupada());
    int32 Gravacoes = 1;
    F.Terminar(true);
    TestFalse(TEXT("avisou que acabou com gravação na espera"), F.Acabou(bTudoCerto));
    while (F.Comecar()) { Gravacoes++; F.Terminar(true); }
    TestEqual(TEXT("20 cliques são a gravação em curso e mais uma"), Gravacoes, 2);
    TestTrue(TEXT("não avisou que acabou"), F.Acabou(bTudoCerto) && bTudoCerto && !F.Ocupada());
    TestFalse(TEXT("avisou duas vezes"), F.Acabou(bTudoCerto));

    // Checkpoint, "Salvar e sair", apagar outro slot e a lista: cada um na sua vez.
    F.Pedir(EPassoDoDisco::Gravar, TEXT("um")); F.Comecar();
    F.Pedir(EPassoDoDisco::Apagar, TEXT("um"));
    F.Pedir(EPassoDoDisco::Lista);
    F.Pedir(EPassoDoDisco::Gravar, TEXT("dois"));
    F.Terminar(false);
    FString Ordem;
    while (F.Comecar()) { Ordem += F.Agora.Qual == EPassoDoDisco::Apagar ? TEXT("apagou ") : F.Agora.Qual == EPassoDoDisco::Lista ? TEXT("lista ") : TEXT("gravou "); Ordem += F.Agora.Slot; F.Terminar(true); }
    TestTrue(TEXT("a ordem dos pedidos mudou"), Ordem == TEXT("apagou umlista gravou dois"));
    TestTrue(TEXT("uma falha no meio se perdeu"), F.Acabou(bTudoCerto) && !bTudoCerto);

    F.Pedir(EPassoDoDisco::Gravar, TEXT("um")); F.Comecar(); F.Terminar(true);
    TestTrue(TEXT("a falha de antes contaminou a rodada seguinte"), F.Acabou(bTudoCerto) && bTudoCerto);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTrocaTeste, "Forja.Partida.Troca", SinaisDaPartida)
bool FTrocaTeste::RunTest(const FString& Parameters)
{
    FFilaDoDisco F;
    bool bTudoCerto = false;
    F.Pedir(EPassoDoDisco::Gravar, TEXT("um")); F.Comecar();
    TestFalse(TEXT("gravar não troca de partida"), F.VaiTrocar());
    for (const EPassoDoDisco Qual : {EPassoDoDisco::Comecar, EPassoDoDisco::Carregar})
    {
        F.Pedir(Qual, TEXT("dois"), NaPraia);
        TestTrue(TEXT("gravaria a partida nova no slot da velha"), F.VaiTrocar());
        F.Terminar(true); F.Comecar();
        TestTrue(TEXT("a fase do jogo novo se perdeu na fila"), F.Agora.Qual == Qual && F.Agora.Fase == NaPraia);
        TestFalse(TEXT("depois da troca, gravar volta a valer"), F.VaiTrocar());
    }
    F.Terminar(true);
    F.Acabou(bTudoCerto);
    F.Pedir(EPassoDoDisco::Carregar, TEXT("um")); F.Comecar(); F.Terminar(true);
    TestFalse(TEXT("carregar não é gravação: a tela fecharia o jogo"), F.Acabou(bTudoCerto));
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FLugarTeste, "Forja.Partida.Lugar", SinaisDaPartida)
bool FLugarTeste::RunTest(const FString& Parameters)
{
    FLugarDoJogador L;
    const auto Em = [](double X) { return FTransform(FRotator(0.f, 0.f, 0.f), FVector(X, 0.f, 90.f)); };
    L.Anotar(NaPraia, Em(100.f), true);
    L.Anotar(NaPraia, Em(500.f), false); // salvou caindo no buraco
    TestTrue(TEXT("voltaria no meio da queda"), L.bSeguro && L.Lugar.GetLocation().X == 100.f);
    L.Anotar(NaCaverna, Em(700.f), false); // entrou na caverna caindo
    TestTrue(TEXT("levaria o lugar da praia para a caverna"), L.Fase == NaCaverna && !L.bSeguro);
    L.Anotar(NaCaverna, Em(800.f), true);
    TestTrue(TEXT("com o pé no chão, vale o lugar de agora"), L.bSeguro && L.Lugar.GetLocation().X == 800.f);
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
    for (const int32 Versao : {1, 2})
    {
        FProgresso P; P.Moedas = 3;
        P.Converter(Versao);
        TestEqual(TEXT("moedas do jogador, lidas de cada versão"), P.Moedas, Versao == 1 ? 30 : 3);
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
