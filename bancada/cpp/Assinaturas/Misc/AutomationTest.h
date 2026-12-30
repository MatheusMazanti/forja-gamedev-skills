#pragma once
// O mesmo formato de teste da engine: o arquivo *Testes.cpp roda aqui e também no Session Frontend da Unreal.
#include "CoreMinimal.h"
#define WITH_DEV_AUTOMATION_TESTS 1
enum class EAutomationTestFlags : uint32 { EditorContext = 1, ClientContext = 2, ServerContext = 4, CommandletContext = 8, ProductFilter = 0x02000000, EngineFilter = 0x04000000, SmokeFilter = 0x01000000 }; // doc: Runtime/Core/EAutomationTestFlags
constexpr EAutomationTestFlags operator|(EAutomationTestFlags A, EAutomationTestFlags B) { return EAutomationTestFlags(uint32(A) | uint32(B)); }
class FAutomationTestBase // doc: Runtime/Core/FAutomationTestBase
{
public:
    FAutomationTestBase(const TCHAR* N) : Forja_Nome(N) { Forja_Todos().push_back(this); }
    virtual ~FAutomationTestBase() = default;
    virtual bool RunTest(const FString& Parameters) = 0;
    bool TestTrue(const TCHAR* What, bool V) { return Forja_Anotar(V, What, "deveria ser verdadeiro"); }
    bool TestFalse(const TCHAR* What, bool V) { return Forja_Anotar(!V, What, "deveria ser falso"); }
    template <class A, class B> bool TestEqual(const TCHAR* What, const A& Obtido, const B& Esperado) { return Forja_Anotar(Obtido == Esperado, What, Forja_Texto(Obtido) + ", e não " + Forja_Texto(Esperado)); }
    // Como na engine, há uma versão float e uma double: misturar as duas é ambíguo e não compila.
    bool TestNearlyEqual(const TCHAR* What, float Obtido, float Esperado, float Erro = 1.e-4f) { return TestNearlyEqual(What, static_cast<double>(Obtido), static_cast<double>(Esperado), static_cast<double>(Erro)); }
    bool TestNearlyEqual(const TCHAR* What, double Obtido, double Esperado, double Erro = 1.e-4) { return Forja_Anotar(std::fabs(Obtido - Esperado) <= Erro, What, Forja_Texto(Obtido) + ", e não " + Forja_Texto(Esperado)); }
    void AddError(const FString& M, int32 = 0) { Forja_Anotar(false, *M, ""); }
    void AddInfo(const FString& M, int32 = 0) { std::printf("    %s\n", Forja_Utf8(*M).c_str()); }
    bool HasAnyErrors() const { return Forja_Falhas > 0; }
    static std::vector<FAutomationTestBase*>& Forja_Todos() { static std::vector<FAutomationTestBase*> T; return T; }
    static std::string Forja_Utf8(const TCHAR* T)
    {
        std::string s;
        for (; *T; ++T) { const unsigned c = *T; if (c < 0x80) { s += char(c); } else if (c < 0x800) { s += char(0xC0 | (c >> 6)); s += char(0x80 | (c & 63)); } else { s += char(0xE0 | (c >> 12)); s += char(0x80 | ((c >> 6) & 63)); s += char(0x80 | (c & 63)); } }
        return s;
    }
    const TCHAR* Forja_Nome; int32 Forja_Falhas = 0, Forja_Feitos = 0;
private:
    template <class T> static std::string Forja_Texto(const T& V) { if constexpr (std::is_arithmetic_v<T>) { return std::to_string(V); } else { return "?"; } }
    bool Forja_Anotar(bool Ok, const TCHAR* What, const std::string& Extra) { Forja_Feitos++; if (!Ok) { Forja_Falhas++; std::printf("FALHOU: %s (%s)\n", Forja_Utf8(What).c_str(), Extra.c_str()); } return Ok; }
};
#define IMPLEMENT_SIMPLE_AUTOMATION_TEST(Classe, Caminho, Sinais) \
    class Classe : public FAutomationTestBase { public: Classe() : FAutomationTestBase(u"" Caminho) { (void)(Sinais); } bool RunTest(const FString& Parameters) override; }; \
    static Classe Forja_##Classe;
