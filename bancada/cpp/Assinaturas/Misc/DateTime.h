#pragma once
#include "CoreMinimal.h"
struct FDateTime // doc: Runtime/Core/FDateTime
{
    FDateTime() = default;
    explicit FDateTime(int64 InTicks) : Forja_T(InTicks) {}
    static FDateTime UtcNow();
    int64 GetTicks() const { return Forja_T; }
    friend bool operator>(const FDateTime& A, const FDateTime& B) { return A.Forja_T > B.Forja_T; }
private:
    int64 Forja_T = 0;
};
