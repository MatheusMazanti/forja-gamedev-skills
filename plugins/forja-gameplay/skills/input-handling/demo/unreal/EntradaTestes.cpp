// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.Entrada.
#include "Misc/AutomationTest.h"
#include "BotaoGuardado.h"
#include "FamiliaDeBotoes.h"
#include "TrocaDeTecla.h"

#if WITH_DEV_AUTOMATION_TESTS
namespace
{
    constexpr auto SinaisDaEntrada = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;

    /** Aperta em T = Aperto; o personagem só pode agir a partir de T = Livre. Conta as ações em 1 s. */
    int32 Acoes(double Aperto, double Livre, int32 Fps)
    {
        FBotaoGuardado B; int32 N = 0; bool bApertou = false;
        for (int32 i = 0; i < Fps; i++)
        {
            const double T = i / static_cast<double>(Fps);
            if (!bApertou && T >= Aperto) { B.Marcar(T); bApertou = true; }
            if (T >= Livre && B.Consumir(T)) { N++; }
        }
        return N;
    }
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FBotaoGuardadoTeste, "Forja.Entrada.Botao", SinaisDaEntrada)
bool FBotaoGuardadoTeste::RunTest(const FString& Parameters)
{
    for (const int32 Fps : {30, 60, 144})
    {
        TestEqual(TEXT("um aperto vale uma ação"), Acoes(0.2, 0., Fps), 1);
        TestEqual(TEXT("apertar 0,08 s antes de pousar vale"), Acoes(0.2, 0.28, Fps), 1);
        TestEqual(TEXT("apertar 0,2 s antes de pousar não vale"), Acoes(0.2, 0.4, Fps), 0);
    }
    TestFalse(TEXT("sem aperto nenhum, a ação aconteceu"), FBotaoGuardado().Consumir(0.01));
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTrocaDeTeclaTeste, "Forja.Entrada.Troca", SinaisDaEntrada)
bool FTrocaDeTeclaTeste::RunTest(const FString& Parameters)
{
    const FName Pular(TEXT("Pular")), Atacar(TEXT("Atacar")), Espaco(TEXT("SpaceBar")), K(TEXT("K")), X(TEXT("Gamepad_FaceButton_Bottom")), B(TEXT("Gamepad_FaceButton_Right"));
    const TArray<FTeclaUsada> Mapa = {{Pular, Espaco, false, 0}, {Pular, X, true, 1}, {Atacar, FName(TEXT("J")), false, 0}};

    FTrocaDeTecla R = FTrocaDeTecla::Decidir(Pular, K, false, Mapa);
    TestTrue(TEXT("tecla livre foi recusada"), R.Conflito.IsNone());
    TestEqual(TEXT("trocar a tecla mexeu na vaga do controle"), R.Vaga, 0);
    TestEqual(TEXT("trocar o botão mexeu na vaga do teclado"), FTrocaDeTecla::Decidir(Pular, B, true, Mapa).Vaga, 1);
    TestTrue(TEXT("tecla de outra ação foi aceita"), FTrocaDeTecla::Decidir(Atacar, Espaco, false, Mapa).Conflito == Pular);
    TestTrue(TEXT("a mesma tecla na mesma linha foi recusada"), FTrocaDeTecla::Decidir(Pular, Espaco, false, Mapa).Conflito.IsNone());
    TestEqual(TEXT("a linha sem botão de controle perdeu a tecla"), FTrocaDeTecla::Decidir(Atacar, B, true, Mapa).Vaga, 1);

    TestTrue(TEXT("o DualSense mostrou botões de outro controle"), FFamiliaDeBotoes::De(TEXT("DualSense"), true, false) == FName(TEXT("ps")));
    TestTrue(TEXT("controle desconhecido mostra Xbox"), FFamiliaDeBotoes::De(TEXT("Gamepad"), true, false) == FName(TEXT("xbox")));
    TestTrue(TEXT("sem controle, mostra teclado"), FFamiliaDeBotoes::De(TEXT("DefaultKeyboardAndMouse"), false, false) == FName(TEXT("teclado")));
    TestTrue(TEXT("no celular, os botões já estão na tela"), FFamiliaDeBotoes::De(TEXT("MobileTouch"), false, true) == FName(TEXT("toque")));
    return !HasAnyErrors();
}
#endif
