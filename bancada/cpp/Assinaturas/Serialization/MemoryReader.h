#pragma once
#include "Serialization/MemoryArchive.h"
class FMemoryReader : public FMemoryArchive // doc: Runtime/Core/FMemoryReader
{
public:
    explicit FMemoryReader(const TArray<uint8>& InBytes, bool bIsPersistent = false) : Forja_Bytes(InBytes) { Forja_Lendo = true; }
    virtual void Serialize(void* V, int64 Length) override
    {
        if (Forja_Erro || Length < 0 || Forja_Onde + Length > Forja_Bytes.Num()) { SetError(); return; }
        if (Length > 0) { std::memcpy(V, Forja_Bytes.GetData() + Forja_Onde, size_t(Length)); Forja_Onde += Length; }
    }
private:
    const TArray<uint8>& Forja_Bytes;
};
