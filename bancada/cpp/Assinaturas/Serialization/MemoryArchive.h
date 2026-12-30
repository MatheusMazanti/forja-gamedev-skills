#pragma once
#include "Serialization/Archive.h"
class FMemoryArchive : public FArchive // doc: Runtime/Core/FMemoryArchive
{
public:
    virtual void Seek(int64 InPos) override { Forja_Onde = InPos; }
    virtual int64 Tell() override { return Forja_Onde; }
protected:
    int64 Forja_Onde = 0;
};
