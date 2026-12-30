#pragma once
#include "UObject.h"
#include "UObject/CoreNet.h"
// Vetores que viajam arredondados. Aqui não arredondam: servem só para o código compilar.
struct FVector_NetQuantize : FVector { FVector_NetQuantize() = default; FVector_NetQuantize(const FVector& InVec) : FVector(InVec) {} }; // doc: Runtime/Engine/FVector_NetQuantize
struct FVector_NetQuantize10 : FVector { FVector_NetQuantize10() = default; FVector_NetQuantize10(const FVector& InVec) : FVector(InVec) {} }; // doc: Runtime/Engine/FVector_NetQuantize10
struct FVector_NetQuantizeNormal : FVector { FVector_NetQuantizeNormal() = default; FVector_NetQuantizeNormal(const FVector& InVec) : FVector(InVec) {} }; // doc: Runtime/Engine/FVector_NetQuantizeNormal
