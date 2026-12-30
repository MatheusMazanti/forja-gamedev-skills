#pragma once
#include "Serialization/Archive.h"
struct FObjectAndNameAsStringProxyArchive : public FArchive // doc: Runtime/CoreUObject/FObjectAndNameAsStringProxyArchi-
{
    FObjectAndNameAsStringProxyArchive(FArchive& InInnerArchive, bool bInLoadIfFindFails);
};
