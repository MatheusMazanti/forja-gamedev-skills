// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.Save.
#include "Misc/AutomationTest.h"
#include "ArquivoDoSave.h"
#include "MigracaoDoSave.h"

#if WITH_DEV_AUTOMATION_TESTS
namespace
{
    constexpr auto SinaisDoSave = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;
    constexpr int32 VersaoDoJogo = 3;

    /** Um disco na memória, que para no meio da gravação quando mandam. */
    struct FDiscoDeTeste : public IDiscoDeSlots
    {
        TMap<FString, TArray<uint8>> Slots;
        int32 CortarEm = -1;   // guarda só estes bytes e diz que deu certo, como um disco cheio que não reclama
        bool bRecusar = false;
        int32 ApagaAte = 9;    // depois de apagar tantos slots, o jogo morre
        virtual bool Existe(const FString& Slot) const override { return Slots.Contains(Slot); }
        virtual bool Ler(const FString& Slot, TArray<uint8>& Bytes) const override { const TArray<uint8>* P = Slots.Find(Slot); if (P) { Bytes = *P; } return P != nullptr; }
        virtual bool Gravar(const FString& Slot, const TArray<uint8>& Bytes) override
        {
            if (bRecusar) { return false; }
            TArray<uint8> Parte = Bytes;
            if (CortarEm >= 0) { Parte.SetNum(FMath::Min(CortarEm, Bytes.Num())); }
            Slots.Add(Slot, Parte);
            return true;
        }
        virtual bool Apagar(const FString& Slot) override { return ApagaAte-- > 0 && Slots.Remove(Slot) > 0; }
    };

    TArray<uint8> BytesDeMoedas(uint8 N) { return {N, 1, 2, 3}; }
    /** As moedas do save que o jogo abriria, ou -1 se não abriria nenhum. */
    int32 MoedasLidas(FDiscoDeTeste& Disco) { const FSaveLido L = FArquivoDoSave(Disco, TEXT("save"), VersaoDoJogo).Ler(); return L.Estado == EEstadoDoSave::Pronto && L.Dados.Num() == 4 ? L.Dados[0] : -1; }
    EEstadoDoSave EstadoDoDisco(FDiscoDeTeste& Disco) { return FArquivoDoSave(Disco, TEXT("save"), VersaoDoJogo).Ler().Estado; }
    bool GravarMoedas(FDiscoDeTeste& Disco, uint8 N, int32 Versao = VersaoDoJogo) { return FArquivoDoSave(Disco, TEXT("save"), Versao).Gravar(BytesDeMoedas(N)); }
    FDiscoDeTeste DiscoComDois() { FDiscoDeTeste D; GravarMoedas(D, 10); GravarMoedas(D, 20); return D; }
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FGravarELerTeste, "Forja.Save.GravarELer", SinaisDoSave)
bool FGravarELerTeste::RunTest(const FString& Parameters)
{
    FDiscoDeTeste D;
    TestTrue(TEXT("inventou um save"), EstadoDoDisco(D) == EEstadoDoSave::NaoExiste);
    for (uint8 N = 1; N <= 5; N++)
    {
        TestTrue(TEXT("não gravou"), GravarMoedas(D, N));
        TestEqual(TEXT("não leu o último"), MoedasLidas(D), int32(N));
    }
    TestEqual(TEXT("usa dois slots, e não mais"), D.Slots.Num(), 2);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FJogoMortoTeste, "Forja.Save.MorteNoMeioDaGravacao", SinaisDoSave)
bool FJogoMortoTeste::RunTest(const FString& Parameters)
{
    const FDiscoDeTeste Antes = DiscoComDois();
    const int32 Inteiro = FEnvelopeDoSave::Fechar(BytesDeMoedas(30), VersaoDoJogo, 3).Num();
    int32 Perdidos = 0, Aceitos = 0;
    for (int32 N = 0; N < Inteiro; N++) // o jogo morre com N bytes no disco; N = 0 é o arquivo vazio
    {
        FDiscoDeTeste D = Antes; D.CortarEm = N;
        Aceitos += GravarMoedas(D, 30) ? 1 : 0;
        Perdidos += MoedasLidas(D) == 20 ? 0 : 1;
        D.CortarEm = -1;
        TestTrue(TEXT("não voltou a gravar"), GravarMoedas(D, 40) && MoedasLidas(D) == 40);
    }
    TestEqual(TEXT("morrer no meio da gravação perdeu o save anterior"), Perdidos, 0);
    TestEqual(TEXT("disse que gravou um arquivo pela metade"), Aceitos, 0);

    FDiscoDeTeste D = Antes; D.bRecusar = true;
    TestFalse(TEXT("falhou calado"), GravarMoedas(D, 30));
    TestEqual(TEXT("a gravação recusada mexeu no save anterior"), MoedasLidas(D), 20);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FApagarOSaveTeste, "Forja.Save.Apagar", SinaisDoSave)
bool FApagarOSaveTeste::RunTest(const FString& Parameters)
{
    for (uint8 Quantos = 1; Quantos <= 3; Quantos++) // o save de agora ora está em um slot, ora no outro
    {
        FDiscoDeTeste D;
        for (uint8 N = 1; N <= Quantos; N++) { GravarMoedas(D, N); }
        FDiscoDeTeste Morto = D; Morto.ApagaAte = Quantos == 1 ? 0 : 1;
        TestFalse(TEXT("disse que apagou, e sobrou um slot"), FArquivoDoSave(Morto, TEXT("save"), VersaoDoJogo).Apagar());
        TestEqual(TEXT("o jogo morreu no meio de apagar, e abriu o save antigo"), MoedasLidas(Morto), int32(Quantos));
        TestTrue(TEXT("não apagou"), FArquivoDoSave(D, TEXT("save"), VersaoDoJogo).Apagar());
        TestTrue(TEXT("o save apagado voltou pelo outro slot"), EstadoDoDisco(D) == EEstadoDoSave::NaoExiste && D.Slots.Num() == 0);
        TestTrue(TEXT("depois de apagar, não gravou a partida nova"), GravarMoedas(D, 9) && MoedasLidas(D) == 9);
    }
    FDiscoDeTeste D; GravarMoedas(D, 200, 4);
    TestFalse(TEXT("apagou um save de versão mais nova"), FArquivoDoSave(D, TEXT("save"), VersaoDoJogo).Apagar());
    TestEqual(TEXT("apagou um save de versão mais nova"), D.Slots.Num(), 1);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FSaveEstragadoTeste, "Forja.Save.ArquivoEstragado", SinaisDoSave)
bool FSaveEstragadoTeste::RunTest(const FString& Parameters)
{
    const FDiscoDeTeste Antes = DiscoComDois(); // o 20 está em save_b, e o 10 em save_a
    const int32 Inteiro = Antes.Slots.FindRef(TEXT("save_b")).Num();
    int32 Passaram = 0;
    for (int32 N = 0; N < Inteiro; N++) // um byte trocado em qualquer lugar: marca, soma, versão, ordem, tamanho ou dados
    {
        FDiscoDeTeste D = Antes; D.Slots.FindOrAdd(TEXT("save_b"))[N] ^= 0x40;
        Passaram += MoedasLidas(D) == 10 ? 0 : 1;
    }
    TestEqual(TEXT("a soma não pegou um byte trocado"), Passaram, 0);

    FDiscoDeTeste D = Antes;
    D.Slots.FindOrAdd(TEXT("save_a")).SetNum(3); D.Slots.FindOrAdd(TEXT("save_b")).SetNum(9);
    TestTrue(TEXT("os dois estragados não é o mesmo que não ter save"), EstadoDoDisco(D) == EEstadoDoSave::Corrompido);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FSaveDoFuturoTeste, "Forja.Save.VersaoMaisNova", SinaisDoSave)
bool FSaveDoFuturoTeste::RunTest(const FString& Parameters)
{
    for (const int32 Futura : {4, 99}) // a seguinte é a de quem voltou uma versão só
    {
        for (const bool bNoPrimeiro : {true, false})
        {
            FDiscoDeTeste D; GravarMoedas(D, 10); if (!bNoPrimeiro) { GravarMoedas(D, 20); }
            GravarMoedas(D, 200, Futura); // o jogo novo gravou no outro slot
            const FDiscoDeTeste Antes = D;
            const FSaveLido Lido = FArquivoDoSave(D, TEXT("save"), VersaoDoJogo).Ler();
            TestTrue(TEXT("não reconheceu a versão do futuro"), Lido.Estado == EEstadoDoSave::VersaoNova);
            TestEqual(TEXT("entregou os dados de uma versão que não conhece"), Lido.Dados.Num(), 0);
            TestFalse(TEXT("o primeiro autosave gravou sobre versão mais nova"), GravarMoedas(D, 1));
            TestFalse(TEXT("o segundo autosave gravou sobre versão mais nova"), GravarMoedas(D, 2));
            for (const FString Slot : {TEXT("save_a"), TEXT("save_b")}) { TestTrue(TEXT("dois autosaves apagaram o save de versão mais nova"), D.Slots.FindRef(Slot) == Antes.Slots.FindRef(Slot)); }
        }
    }
    FDiscoDeTeste Velho; GravarMoedas(Velho, 7, 1);
    TestEqual(TEXT("save de versão antiga abre"), MoedasLidas(Velho), 7);
    TestEqual(TEXT("a versão de quem gravou chega à migração"), FArquivoDoSave(Velho, TEXT("save"), VersaoDoJogo).Ler().Versao, 1);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMigracaoTeste, "Forja.Save.Migracao", SinaisDoSave)
bool FMigracaoTeste::RunTest(const FString& Parameters)
{
    TestEqual(TEXT("versão do jogo"), FMigracaoDoSave::Versao(), VersaoDoJogo);
    FDadosDoJogo V1; V1.Ouro = 7; V1.bPassouFase1 = true;
    FMigracaoDoSave::Subir(V1, 1);
    TestEqual(TEXT("moedas vindas da versão 1"), V1.Moedas, 7);
    TestTrue(TEXT("fases vindas da versão 1"), V1.Fases == TArray<FName>{FName(TEXT("1"))});

    FDadosDoJogo V2; V2.Moedas = 5;
    FMigracaoDoSave::Subir(V2, 2);
    TestEqual(TEXT("a versão 2 repetiu o degrau 1"), V2.Moedas, 5);
    TestEqual(TEXT("fase que ninguém venceu"), V2.Fases.Num(), 0);

    FDadosDoJogo V3; V3.Moedas = 12; V3.Fases = {FName(TEXT("lago"))}; V3.Ouro = 99;
    FMigracaoDoSave::Subir(V3, 3);
    TestTrue(TEXT("a versão atual passou por um degrau"), V3.Moedas == 12 && V3.Fases.Num() == 1);
    return !HasAnyErrors();
}
#endif
