#pragma once
#include "UObject.h"
class UScriptStruct : public UStruct {}; // doc: Runtime/CoreUObject/UScriptStruct
class UEnum : public UObject {}; // doc: Runtime/CoreUObject/UEnum
template <class T> UEnum* StaticEnum();
template <class CPPSTRUCT> struct TStructOpsTypeTraitsBase2 { enum { WithNetDeltaSerializer = false }; }; // doc: Runtime/CoreUObject/TStructOpsTypeTraitsBase2
template <class CPPSTRUCT> struct TStructOpsTypeTraits : TStructOpsTypeTraitsBase2<CPPSTRUCT> {}; // doc: Runtime/CoreUObject/TStructOpsTypeTraits
template <class T> struct TBaseStructure { static UScriptStruct* Get(); }; // sem página própria: na engine, devolve T::StaticStruct()
