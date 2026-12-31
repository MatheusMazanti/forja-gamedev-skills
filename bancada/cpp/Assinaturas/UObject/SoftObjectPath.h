#pragma once
#include "UObject.h"
struct FSoftObjectPath { FSoftObjectPath() = default; FSoftObjectPath(const FString& Path) {} bool IsNull() const; FString ToString() const; }; // doc: Runtime/CoreUObject/FSoftObjectPath
struct FSoftClassPath // doc: Runtime/CoreUObject/FSoftClassPath + Runtime/CoreUObject/FSoftObjectPath
{
    FSoftClassPath() = default;
    FSoftClassPath(const FString& PathString) : Forja_Caminho(PathString) {}
    FSoftClassPath(const UClass* InClass);
    template <class T> UClass* TryLoadClass() const { return nullptr; }
    bool IsNull() const { return Forja_Caminho.IsEmpty(); }
private:
    FString Forja_Caminho;
};
