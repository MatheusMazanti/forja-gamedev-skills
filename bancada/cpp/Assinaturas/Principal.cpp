// Roda todos os testes de automação do arquivo, como faria "Automation RunTests".
#include "Misc/AutomationTest.h"
int main()
{
    int32 Ruins = 0, Casos = 0;
    for (FAutomationTestBase* T : FAutomationTestBase::Forja_Todos())
    {
        if (!T->RunTest(FString()) && T->Forja_Falhas == 0) { T->AddError(FString(TEXT("RunTest devolveu false"))); }
        if (T->Forja_Feitos == 0) { T->AddError(FString(TEXT("teste sem nenhuma conferência"))); }
        Ruins += T->Forja_Falhas ? 1 : 0; Casos++;
    }
    std::printf("%d testes, %d com falha\n", Casos, Ruins);
    return Ruins || !Casos ? 1 : 0;
}
