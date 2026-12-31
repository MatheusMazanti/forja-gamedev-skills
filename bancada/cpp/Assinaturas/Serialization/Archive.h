#pragma once
// Lê e grava de verdade, para a lógica do save poder ser testada: números, texto, lista e versão própria.
#include "CoreMinimal.h"
#include "Serialization/CustomVersion.h"
#include <cstring>
class FArchiveState // doc: Runtime/Core/FArchiveState
{
public:
    virtual ~FArchiveState() = default;
    uint8 ArIsSaveGame = 0, ArNoDelta = 0;
    bool IsLoading() const { return Forja_Lendo; }
    bool IsSaving() const { return !Forja_Lendo; }
    bool IsSaveGame() const { return ArIsSaveGame != 0; }
    bool IsError() const { return Forja_Erro; }
    void SetError() { Forja_Erro = true; }
    int32 CustomVer(const FGuid& Key) const { const int32* V = Forja_Quais().Find(Key); return V ? *V : -1; }
    void SetCustomVersion(const FGuid& Key, int32 Version, FName FriendlyName) { Forja_Quais().Add(Key, Version); }
protected:
    /** Quem lê sem dizer com que versão os bytes foram gravados recebe a versão atual, e a conversão não roda. */
    virtual TMap<FGuid, int32>& Forja_Quais() const { if (Forja_Lendo && !Forja_Iniciou) { Forja_Vers = Forja_Versoes::Registradas(); } Forja_Iniciou = true; return Forja_Vers; }
    bool Forja_Lendo = false, Forja_Erro = false;
    mutable bool Forja_Iniciou = false; mutable TMap<FGuid, int32> Forja_Vers;
};
class FArchive : public FArchiveState // doc: Runtime/Core/FArchive
{
public:
    virtual void Serialize(void* V, int64 Length) {}
    virtual void Seek(int64 InPos) {}
    virtual int64 Tell() { return 0; }
    virtual void UsingCustomVersion(const FGuid& Guid) { if (!Forja_Lendo) { const int32* V = Forja_Versoes::Registradas().Find(Guid); check(V); Forja_Quais().Add(Guid, *V); } }
};
template <class T> requires (std::is_arithmetic_v<T> && !std::is_same_v<T, bool>) FArchive& operator<<(FArchive& Ar, T& V) { Ar.Serialize(&V, sizeof(T)); return Ar; }
inline FArchive& operator<<(FArchive& Ar, bool& V) { uint32 N = V ? 1u : 0u; Ar.Serialize(&N, sizeof(N)); V = N != 0; return Ar; }
template <class T> FArchive& operator<<(FArchive& Ar, TArray<T>& V)
{
    int32 N = V.Num(); Ar << N;
    if (Ar.IsLoading()) { if (N < 0 || Ar.IsError()) { Ar.SetError(); return Ar; } V.Empty(); }
    if constexpr (std::is_same_v<T, uint8>) { if (Ar.IsLoading()) { V.SetNum(N); } Ar.Serialize(V.GetData(), N); }
    else { for (int32 i = 0; i < N && !Ar.IsError(); i++) { if (Ar.IsLoading()) { V.Add(T()); } Ar << V[i]; } }
    return Ar;
}
