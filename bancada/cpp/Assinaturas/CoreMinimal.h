#pragma once
// O pedaço do núcleo da Unreal que as skills usam. Não é código da Epic: foi escrito à mão a partir da documentação pública.
// Contas, vetores, listas e textos FUNCIONAM, com o mesmo resultado da engine, para a lógica poder ser testada aqui.
// Classes de jogo (nos outros arquivos) são só assinaturas: compilam e não fazem nada.
// "// doc: caminho" diz a página da API de cada tipo; bancada/cpp/conferir_api.py procura cada membro nela.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <functional>
#include <limits>
#include <map>
#include <memory>
#include <optional>
#include <string>
#include <type_traits>
#include <utility>
#include <vector>

using int8 = std::int8_t; using int16 = std::int16_t; using int32 = std::int32_t; using int64 = std::int64_t;
using uint8 = std::uint8_t; using uint16 = std::uint16_t; using uint32 = std::uint32_t; using uint64 = std::uint64_t;
using TCHAR = char16_t; using SIZE_T = std::size_t;
#define TEXT(x) u##x
#define UE_PI (3.1415926535897932f)
#define PI UE_PI
#define UE_SMALL_NUMBER (1.e-8f)
#define UE_KINDA_SMALL_NUMBER (1.e-4f)
#define KINDA_SMALL_NUMBER UE_KINDA_SMALL_NUMBER
#define INDEX_NONE (-1)
#define FORCEINLINE inline
#define WITH_EDITOR 1 // na engine, 0 no jogo empacotado; aqui 1, para o código só de editor também compilar
#define UE_DEPRECATED(Versao, Mensagem) [[deprecated(Mensagem)]]
#define check(x) do { if (!(x)) { std::abort(); } } while (0)
#define checkf(x, ...) check(x)
#define ensure(x) (!!(x))
#define ensureMsgf(x, ...) (!!(x))
#define UE_LOG(Categoria, Nivel, Formato, ...) ForjaSo::Ignorar(Formato, ##__VA_ARGS__)
#define DECLARE_LOG_CATEGORY_EXTERN(Nome, Padrao, Compilado)
#define DEFINE_LOG_CATEGORY(Nome)
#define DEFINE_LOG_CATEGORY_STATIC(Nome, Padrao, Compilado)
namespace ForjaSo { template <class... T> inline void Ignorar(T&&...) {} }

// O que o UHT lê. O cabeçalho .generated.h de cada classe é criado por bancada/cpp.mjs, como o UHT faz.
#define UCLASS(...)
#define USTRUCT(...)
#define UENUM(...)
#define UINTERFACE(...)
#define UPROPERTY(...)
#define UFUNCTION(...)
#define UPARAM(...)
#define UMETA(...)
#define FORJA_JUNTAR_(a, b, c, d) a##b##c##d
#define FORJA_JUNTAR(a, b, c, d) FORJA_JUNTAR_(a, b, c, d)
#define GENERATED_BODY(...) FORJA_JUNTAR(CURRENT_FILE_ID, _, __LINE__, _GENERATED_BODY)

template <class T> constexpr std::remove_reference_t<T>&& MoveTemp(T&& x) { return static_cast<std::remove_reference_t<T>&&>(x); }

struct FMath // doc: Runtime/Core/FMath + Runtime/Core/FGenericPlatformMath
{
    template <class T> static constexpr T Abs(T A) { return A < T(0) ? -A : A; }
    template <class T> static constexpr T Square(T A) { return A * A; }
    template <class T> static constexpr T Sign(T A) { return A > T(0) ? T(1) : A < T(0) ? T(-1) : T(0); }
    // Como na engine: os dois iguais, ou os dois de ponto flutuante. Misturar int com float é ambíguo e não compila.
    template <class A, class B> static constexpr bool Forja_Combina = std::is_same_v<A, B> || (std::is_floating_point_v<A> && std::is_floating_point_v<B>);
    template <class A, class B> requires Forja_Combina<A, B> static constexpr std::common_type_t<A, B> Max(A a, B b) { using C = std::common_type_t<A, B>; return C(a) >= C(b) ? C(a) : C(b); }
    template <class A, class B> requires Forja_Combina<A, B> static constexpr std::common_type_t<A, B> Min(A a, B b) { using C = std::common_type_t<A, B>; return C(a) <= C(b) ? C(a) : C(b); }
    template <class T, class A, class B> requires (Forja_Combina<T, A> && Forja_Combina<T, B>) static constexpr std::common_type_t<T, A, B> Clamp(T X, A Mi, B Ma) { return Max(Min(X, Ma), Mi); }
    template <class T, class U> static constexpr T Lerp(const T& A, const T& B, const U& Alpha) { return T(A + (B - A) * Alpha); }
    template <class T> static auto Sqrt(T A) { return std::sqrt(A); }
    template <class T> static auto Exp(T A) { return std::exp(A); }
    template <class A, class B> static auto Pow(A a, B b) { return std::pow(a, b); }
    template <class T> static auto Sin(T A) { return std::sin(A); }
    template <class T> static auto Cos(T A) { return std::cos(A); }
    template <class T> static auto Tan(T A) { return std::tan(A); }
    template <class T> static auto Acos(T A) { return std::acos(A < T(-1) ? T(-1) : A > T(1) ? T(1) : A); }
    template <class A, class B> static auto Atan2(A Y, B X) { return std::atan2(Y, X); }
    template <class A, class B> static auto Fmod(A X, B Y) { return std::fmod(X, Y); }
    static int32 RoundToInt(double F) { return int32(std::floor(F + 0.5)); }
    static int32 FloorToInt(double F) { return int32(std::floor(F)); }
    static int32 CeilToInt(double F) { return int32(std::ceil(F)); }
    static int32 TruncToInt(double F) { return int32(F); }
    template <class T> static constexpr T DivideAndRoundUp(T A, T B) { return (A + B - 1) / B; }
    template <class T> static constexpr auto DegreesToRadians(T D) { return D * (std::common_type_t<T, float>(3.14159265358979323846) / 180); }
    template <class T> static constexpr auto RadiansToDegrees(T R) { return R * (180 / std::common_type_t<T, float>(3.14159265358979323846)); }
    static bool IsNearlyEqual(double A, double B, double Erro = 1.e-8) { return std::fabs(A - B) <= Erro; }
    static bool IsNearlyZero(double A, double Erro = 1.e-8) { return std::fabs(A) <= Erro; }
    static double FInterpTo(double Atual, double Alvo, double Dt, double Rapidez) // anda uma fração do que falta: Rapidez <= 0 pula direto
    {
        if (Rapidez <= 0) { return Alvo; }
        const double D = Alvo - Atual;
        return D * D < 1.e-8 ? Alvo : Atual + D * Clamp(Dt * Rapidez, 0.0, 1.0);
    }
    static double FInterpConstantTo(double Atual, double Alvo, double Dt, double Rapidez)
    {
        const double D = Alvo - Atual;
        return D * D < 1.e-8 ? Alvo : Atual + Clamp(D, -Rapidez * Dt, Rapidez * Dt);
    }
    static double UnwindDegrees(double A) { while (A > 180) { A -= 360; } while (A < -180) { A += 360; } return A; }
    static double FindDeltaAngleDegrees(double A, double B) { return UnwindDegrees(B - A); }
    template <class V> static void SegmentDistToSegmentSafe(V A1, V B1, V A2, V B2, V& OutP1, V& OutP2) // os dois pontos mais próximos; aceita segmento de tamanho zero
    {
        const V D1 = B1 - A1, D2 = B2 - A2, R = A1 - A2;
        const double A = D1 | D1, E = D2 | D2, F = D2 | R, C = D1 | R, B = D1 | D2, Det = A * E - B * B;
        double S = A > 1.e-8 && Det > 1.e-8 ? Clamp((B * F - C * E) / Det, 0.0, 1.0) : 0.0;
        const double T = E > 1.e-8 ? Clamp((B * S + F) / E, 0.0, 1.0) : 0.0;
        S = A > 1.e-8 ? Clamp((B * T - C) / A, 0.0, 1.0) : 0.0;
        OutP1 = A1 + D1 * S; OutP2 = A2 + D2 * T;
    }
};

// Na engine, vetor e giro sem valor nascem com o que havia na memória. Aqui nascem com NaN, para o teste acusar quem esqueceu.
template <class T> constexpr T Forja_Lixo = std::numeric_limits<T>::quiet_NaN();
template <class T> struct TVector2 // doc: Runtime/Core/TVector2
{
    T X = Forja_Lixo<T>, Y = Forja_Lixo<T>;
    constexpr TVector2() = default;
    constexpr TVector2(T x, T y) : X(x), Y(y) {}
    TVector2 operator+(const TVector2& V) const { return {X + V.X, Y + V.Y}; }
    TVector2 operator-(const TVector2& V) const { return {X - V.X, Y - V.Y}; }
    TVector2 operator*(T S) const { return {X * S, Y * S}; }
    T Size() const { return std::sqrt(X * X + Y * Y); }
    T SizeSquared() const { return X * X + Y * Y; }
    TVector2 GetSafeNormal(T Erro = T(1.e-8)) const { const T L = Size(); return L * L > Erro ? TVector2(X / L, Y / L) : TVector2(0, 0); }
    static inline const TVector2 ZeroVector{0, 0};
};
template <class T> struct TRotator;
template <class T> struct TVector // doc: Runtime/Core/TVector
{
    T X = Forja_Lixo<T>, Y = Forja_Lixo<T>, Z = Forja_Lixo<T>;
    constexpr TVector() = default;
    explicit constexpr TVector(T V) : X(V), Y(V), Z(V) {}
    constexpr TVector(T x, T y, T z) : X(x), Y(y), Z(z) {}
    TVector operator+(const TVector& V) const { return {X + V.X, Y + V.Y, Z + V.Z}; }
    TVector operator-(const TVector& V) const { return {X - V.X, Y - V.Y, Z - V.Z}; }
    TVector operator-() const { return {-X, -Y, -Z}; }
    TVector operator*(T S) const { return {X * S, Y * S, Z * S}; }
    TVector operator/(T S) const { return {X / S, Y / S, Z / S}; }
    T operator|(const TVector& V) const { return X * V.X + Y * V.Y + Z * V.Z; }
    TVector operator^(const TVector& V) const { return {Y * V.Z - Z * V.Y, Z * V.X - X * V.Z, X * V.Y - Y * V.X}; }
    TVector& operator+=(const TVector& V) { return *this = *this + V; }
    TVector& operator-=(const TVector& V) { return *this = *this - V; }
    TVector& operator*=(T S) { return *this = *this * S; }
    bool operator==(const TVector& V) const { return X == V.X && Y == V.Y && Z == V.Z; }
    bool Equals(const TVector& V, T Erro = T(1.e-4)) const { return std::fabs(X - V.X) <= Erro && std::fabs(Y - V.Y) <= Erro && std::fabs(Z - V.Z) <= Erro; }
    bool IsNearlyZero(T Erro = T(1.e-4)) const { return Equals(TVector(0, 0, 0), Erro); }
    bool IsZero() const { return X == 0 && Y == 0 && Z == 0; }
    T Size() const { return std::sqrt(SizeSquared()); }
    T Length() const { return Size(); }
    T SizeSquared() const { return X * X + Y * Y + Z * Z; }
    T Size2D() const { return std::sqrt(X * X + Y * Y); }
    T SizeSquared2D() const { return X * X + Y * Y; }
    TVector GetSafeNormal(T Erro = T(1.e-8)) const { const T Q = SizeSquared(); return Q < Erro ? TVector(0, 0, 0) : *this / std::sqrt(Q); }
    TVector GetSafeNormal2D(T Erro = T(1.e-8)) const { return TVector(X, Y, 0).GetSafeNormal(Erro); }
    TVector GetClampedToMaxSize(T Max) const { const T L = Size(); return L > Max ? *this * (Max / L) : *this; }
    TRotator<T> Rotation() const;
    static T Dist(const TVector& A, const TVector& B) { return (A - B).Size(); }
    static T DistSquared(const TVector& A, const TVector& B) { return (A - B).SizeSquared(); }
    static T Dist2D(const TVector& A, const TVector& B) { return (A - B).Size2D(); }
    static T DotProduct(const TVector& A, const TVector& B) { return A | B; }
    static TVector CrossProduct(const TVector& A, const TVector& B) { return A ^ B; }
    static inline const TVector ZeroVector{0, 0, 0}, OneVector{1, 1, 1}, UpVector{0, 0, 1}, ForwardVector{1, 0, 0}, RightVector{0, 1, 0};
};
template <class T> TVector<T> operator*(double S, const TVector<T>& V) { return V * T(S); }
template <class T> struct TRotator // doc: Runtime/Core/TRotator
{
    T Pitch = Forja_Lixo<T>, Yaw = Forja_Lixo<T>, Roll = Forja_Lixo<T>;
    constexpr TRotator() = default;
    constexpr TRotator(T p, T y, T r) : Pitch(p), Yaw(y), Roll(r) {}
    TRotator operator+(const TRotator& R) const { return {Pitch + R.Pitch, Yaw + R.Yaw, Roll + R.Roll}; }
    TRotator operator-(const TRotator& R) const { return {Pitch - R.Pitch, Yaw - R.Yaw, Roll - R.Roll}; }
    TVector<T> Vector() const { const T P = FMath::DegreesToRadians(Pitch), Y = FMath::DegreesToRadians(Yaw); return {std::cos(P) * std::cos(Y), std::cos(P) * std::sin(Y), std::sin(P)}; }
    TVector<T> RotateVector(const TVector<T>& V) const // aplica Roll, depois Pitch, depois Yaw, como FRotationMatrix
    {
        const T P = FMath::DegreesToRadians(Pitch), Y = FMath::DegreesToRadians(Yaw), R = FMath::DegreesToRadians(Roll);
        const T SP = std::sin(P), CP = std::cos(P), SY = std::sin(Y), CY = std::cos(Y), SR = std::sin(R), CR = std::cos(R);
        const TVector<T> EX(CP * CY, CP * SY, SP), EY(SR * SP * CY - CR * SY, SR * SP * SY + CR * CY, -SR * CP), EZ(-(CR * SP * CY + SR * SY), CY * SR - CR * SP * SY, CR * CP);
        return EX * V.X + EY * V.Y + EZ * V.Z;
    }
    TVector<T> UnrotateVector(const TVector<T>& V) const { return {V | RotateVector(TVector<T>(1, 0, 0)), V | RotateVector(TVector<T>(0, 1, 0)), V | RotateVector(TVector<T>(0, 0, 1))}; }
    static T NormalizeAxis(T A) { return T(FMath::UnwindDegrees(A)); }
    TRotator GetNormalized() const { return {T(FMath::UnwindDegrees(Pitch)), T(FMath::UnwindDegrees(Yaw)), T(FMath::UnwindDegrees(Roll))}; }
    static inline const TRotator ZeroRotator{0, 0, 0};
};
template <class T> TRotator<T> TVector<T>::Rotation() const { return {T(FMath::RadiansToDegrees(std::atan2(Z, std::sqrt(X * X + Y * Y)))), T(FMath::RadiansToDegrees(std::atan2(Y, X))), T(0)}; }
using FVector = TVector<double>; using FVector2D = TVector2<double>; using FRotator = TRotator<double>;
struct FTransform // doc: Runtime/Core/TTransform
{
    FTransform() = default;
    explicit FTransform(const FVector& L) : Forja_Lugar(L) {}
    FTransform(const FRotator& R, const FVector& L) : Forja_Giro(R), Forja_Lugar(L) {}
    FVector GetLocation() const { return Forja_Lugar; }
    void SetLocation(const FVector& L) { Forja_Lugar = L; }
    FRotator Rotator() const { return Forja_Giro; }
private:
    FRotator Forja_Giro{0, 0, 0}; FVector Forja_Lugar{0, 0, 0}; // a engine começa a transformação na identidade
};

class FString // doc: Runtime/Core/FString
{
public:
    FString() = default;
    FString(const TCHAR* T) : Forja_S(T ? T : u"") {}
    const TCHAR* operator*() const { return Forja_S.c_str(); }
    int32 Len() const { return int32(Forja_S.size()); }
    bool IsEmpty() const { return Forja_S.empty(); }
    bool Contains(const FString& O) const { return Forja_S.find(O.Forja_S) != std::u16string::npos; }
    bool Equals(const FString& O) const { return Forja_S == O.Forja_S; }
    FString operator+(const FString& O) const { FString R; R.Forja_S = Forja_S + O.Forja_S; return R; }
    FString& operator+=(const FString& O) { Forja_S += O.Forja_S; return *this; }
    bool operator==(const FString& O) const { return Forja_S == O.Forja_S; }
    static FString FromInt(int32 N) { FString R; for (char c : std::to_string(N)) { R.Forja_S += char16_t(c); } return R; }
    static FString SanitizeFloat(double V) { FString R; for (char c : std::to_string(V)) { R.Forja_S += char16_t(c); } return R; }
    template <class... T> static FString Printf(const TCHAR* Formato, T...) { return FString(Formato); } // aqui não preenche os valores: serve só para mensagem
    friend bool operator<(const FString& A, const FString& B) { return A.Forja_S < B.Forja_S; }
private:
    std::u16string Forja_S;
};
class FName // doc: Runtime/Core/FName
{
public:
    FName() = default;
    FName(const TCHAR* T) : Forja_S(T) {}
    FString ToString() const { return Forja_S; }
    bool IsNone() const { return Forja_S.IsEmpty(); }
    bool operator==(const FName& O) const { return Forja_S == O.Forja_S; }
    friend bool operator<(const FName& A, const FName& B) { return A.Forja_S < B.Forja_S; }
private:
    FString Forja_S;
};
inline const FName NAME_None{};
class FText { public: static FText FromString(const FString& S) { FText T; T.Forja_S = S; return T; } FString ToString() const { return Forja_S; } private: FString Forja_S; }; // doc: Runtime/Core/FText
#define LOCTEXT(Chave, Texto) FText::FromString(TEXT(Texto))
#define NSLOCTEXT(Espaco, Chave, Texto) FText::FromString(TEXT(Texto))

template <class T> class TArray // doc: Runtime/Core/TArray
{
    using Guardado = std::conditional_t<std::is_same_v<T, bool>, uint8, T>; // vector<bool> não devolve referência
public:
    TArray() = default;
    TArray(std::initializer_list<T> L) { for (const T& x : L) { V.push_back(x); } }
    int32 Num() const { return int32(V.size()); }
    bool IsEmpty() const { return V.empty(); }
    bool IsValidIndex(int32 i) const { return i >= 0 && i < Num(); }
    T& operator[](int32 i) { check(IsValidIndex(i)); return reinterpret_cast<T&>(V[size_t(i)]); }
    const T& operator[](int32 i) const { check(IsValidIndex(i)); return reinterpret_cast<const T&>(V[size_t(i)]); }
    T& Last(int32 Do = 0) { return (*this)[Num() - 1 - Do]; }
    const T& Last(int32 Do = 0) const { return (*this)[Num() - 1 - Do]; }
    int32 Add(const T& x) { V.push_back(x); return Num() - 1; }
    int32 Add(T&& x) { V.push_back(static_cast<T&&>(x)); return Num() - 1; }
    template <class... A> int32 Emplace(A&&... a) { V.emplace_back(std::forward<A>(a)...); return Num() - 1; }
    int32 AddUnique(const T& x) { const int32 i = Find(x); return i == INDEX_NONE ? Add(x) : i; }
    void Append(const TArray& O) { V.insert(V.end(), O.V.begin(), O.V.end()); }
    void Insert(const T& x, int32 i) { V.insert(V.begin() + i, x); }
    T Pop() { T x = MoveTemp(Last()); V.pop_back(); return x; }
    void RemoveAt(int32 i) { check(IsValidIndex(i)); V.erase(V.begin() + i); }
    void RemoveAtSwap(int32 i) { check(IsValidIndex(i)); std::swap(V[size_t(i)], V.back()); V.pop_back(); }
    int32 Remove(const T& x) { const int32 n = Num(); V.erase(std::remove(V.begin(), V.end(), x), V.end()); return n - Num(); }
    template <class P> int32 RemoveAll(const P& p) { const int32 n = Num(); V.erase(std::remove_if(V.begin(), V.end(), p), V.end()); return n - Num(); }
    int32 Find(const T& x) const { for (int32 i = 0; i < Num(); i++) { if ((*this)[i] == x) { return i; } } return INDEX_NONE; }
    bool Contains(const T& x) const { return Find(x) != INDEX_NONE; }
    template <class P> const T* FindByPredicate(P p) const { for (const T& x : *this) { if (p(x)) { return &x; } } return nullptr; }
    template <class P> T* FindByPredicate(P p) { for (T& x : *this) { if (p(x)) { return &x; } } return nullptr; }
    template <class P> int32 IndexOfByPredicate(P p) const { for (int32 i = 0; i < Num(); i++) { if (p((*this)[i])) { return i; } } return INDEX_NONE; }
    template <class P> bool ContainsByPredicate(P p) const { return IndexOfByPredicate(p) != INDEX_NONE; }
    void Sort() { std::sort(V.begin(), V.end()); }
    template <class P> void Sort(const P& p) { std::sort(V.begin(), V.end(), p); }
    void Reserve(int32 n) { V.reserve(size_t(n)); }
    void SetNum(int32 n) { V.resize(size_t(n)); }
    void Init(const T& x, int32 n) { V.assign(size_t(n), x); }
    void Empty(int32 = 0) { V.clear(); }
    void Reset(int32 = 0) { V.clear(); }
    void Swap(int32 a, int32 b) { std::swap(V[size_t(a)], V[size_t(b)]); }
    T* GetData() { return reinterpret_cast<T*>(V.data()); }
    const T* GetData() const { return reinterpret_cast<const T*>(V.data()); }
    bool operator==(const TArray& O) const { return V == O.V; }
    T* begin() { return GetData(); }
    T* end() { return GetData() + Num(); }
    const T* begin() const { return GetData(); }
    const T* end() const { return GetData() + Num(); }
private:
    std::vector<Guardado> V;
};
template <class K, class V> struct TPair { K Key; V Value; };
template <class K, class V> class TMap // doc: Runtime/Core/TMap + guia:map-containers-in-unreal-engine
{
public:
    V& Add(const K& k, const V& v) { V* p = Find(k); if (p) { return *p = v; } P.Add({k, v}); return P.Last().Value; }
    V& FindOrAdd(const K& k) { V* p = Find(k); if (p) { return *p; } P.Add({k, V()}); return P.Last().Value; }
    V* Find(const K& k) { for (auto& x : P) { if (x.Key == k) { return &x.Value; } } return nullptr; }
    const V* Find(const K& k) const { return const_cast<TMap*>(this)->Find(k); }
    V FindRef(const K& k) const { const V* p = Find(k); return p ? *p : V(); }
    bool Contains(const K& k) const { return Find(k) != nullptr; }
    int32 Remove(const K& k) { return P.RemoveAll([&](const auto& x) { return x.Key == k; }); }
    int32 Num() const { return P.Num(); }
    bool IsEmpty() const { return P.IsEmpty(); }
    void Empty() { P.Empty(); }
    auto begin() { return P.begin(); }
    auto end() { return P.end(); }
    auto begin() const { return P.begin(); }
    auto end() const { return P.end(); }
private:
    TArray<TPair<K, V>> P;
};
template <class T> class TSet // doc: Runtime/Core/TSparseSet + guia:set-containers-in-unreal-engine
{
public:
    void Add(const T& x) { V.AddUnique(x); }
    bool Contains(const T& x) const { return V.Contains(x); }
    int32 Remove(const T& x) { return V.Remove(x); }
    int32 Num() const { return V.Num(); }
    void Empty() { V.Empty(); }
    auto begin() const { return V.begin(); }
    auto end() const { return V.end(); }
private:
    TArray<T> V;
};
template <class T> class TOptional // doc: Runtime/Core/TOptional
{
public:
    TOptional() = default;
    TOptional(const T& x) : V(x) {}
    bool IsSet() const { return V.has_value(); }
    const T& GetValue() const { check(V.has_value()); return *V; }
    void Reset() { V.reset(); }
private:
    std::optional<T> V;
};
template <class T> class TArrayView { public: TArrayView(const TArray<T>& A) : A_(&A) {} int32 Num() const { return A_->Num(); } const T& operator[](int32 i) const { return (*A_)[i]; } private: const TArray<T>* A_; };
template <class T> using TConstArrayView = TArrayView<T>;
template <class T> class TUniquePtr // doc: Runtime/Core/TUniquePtr
{
public:
    TUniquePtr(T* p = nullptr) : P(p) {}
    T* Get() const { return P.get(); }
    T* operator->() const { return P.get(); }
    T& operator*() const { return *P; }
    explicit operator bool() const { return P != nullptr; }
    bool IsValid() const { return P != nullptr; }
    void Reset(T* p = nullptr) { P.reset(p); }
private:
    std::unique_ptr<T> P;
};
template <class T, class... A> TUniquePtr<T> MakeUnique(A&&... a) { return TUniquePtr<T>(new T(std::forward<A>(a)...)); }

struct FRandomStream // doc: Runtime/Core/FRandomStream
{
    explicit FRandomStream(int32 Semente = 0) : Forja_S(Semente) {}
    void Initialize(int32 Semente) { Forja_S = Semente; }
    float GetFraction() const { Forja_S = int32(uint32(Forja_S) * 196314165U + 907633515U); return float(uint32(Forja_S) >> 9) / float(1 << 23); }
    float FRand() const { return GetFraction(); }
    float FRandRange(float Mi, float Ma) const { return Mi + (Ma - Mi) * GetFraction(); }
    int32 RandHelper(int32 A) const { return A > 0 ? std::min(int32(GetFraction() * float(A)), A - 1) : 0; }
    int32 RandRange(int32 Mi, int32 Ma) const { return Mi + RandHelper(Ma - Mi + 1); }
    int32 GetCurrentSeed() const { return Forja_S; }
private:
    mutable int32 Forja_S;
};
