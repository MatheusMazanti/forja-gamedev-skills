#pragma once
#include "CoreMinimal.h"
struct FGuid // doc: Runtime/Core/FGuid
{
    uint32 A = 0, B = 0, C = 0, D = 0;
    constexpr FGuid() = default;
    constexpr FGuid(uint32 InA, uint32 InB, uint32 InC, uint32 InD) : A(InA), B(InB), C(InC), D(InD) {}
    bool IsValid() const { return (A | B | C | D) != 0; }
    void Invalidate() { A = B = C = D = 0; }
    static FGuid NewGuid() { static uint32 Forja_N = 0; ++Forja_N; return FGuid(0xF0A1A000u, Forja_N, ~Forja_N, 7u); } // aqui conta de um em um; na engine é aleatório
    friend bool operator==(const FGuid& X, const FGuid& Y) { return X.A == Y.A && X.B == Y.B && X.C == Y.C && X.D == Y.D; }
};
