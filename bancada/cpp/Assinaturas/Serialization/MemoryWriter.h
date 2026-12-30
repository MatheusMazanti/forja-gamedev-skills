#pragma once
#include "Serialization/MemoryArchive.h"
class FMemoryWriter : public FMemoryArchive // doc: Runtime/Core/FMemoryWriter + Runtime/Core/FArchive
{
public:
    explicit FMemoryWriter(TArray<uint8>& InBytes, bool bIsPersistent = false) : Forja_Bytes(InBytes) {}
    virtual void Serialize(void* V, int64 Length) override
    {
        if (Length <= 0) { return; }
        if (Forja_Onde + Length > Forja_Bytes.Num()) { Forja_Bytes.SetNum(int32(Forja_Onde + Length)); }
        std::memcpy(Forja_Bytes.GetData() + Forja_Onde, V, size_t(Length)); Forja_Onde += Length;
    }
private:
    TArray<uint8>& Forja_Bytes;
};
