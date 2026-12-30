#pragma once
#include "CoreMinimal.h"
struct FColor // doc: Runtime/Core/FColor
{
    uint8 B = 0, G = 0, R = 0, A = 255;
    constexpr FColor() = default;
    constexpr FColor(uint8 InR, uint8 InG, uint8 InB, uint8 InA = 255) : B(InB), G(InG), R(InR), A(InA) {}
    static const FColor White;
    static const FColor Black;
    static const FColor Red;
    static const FColor Green;
    static const FColor Yellow;
};
