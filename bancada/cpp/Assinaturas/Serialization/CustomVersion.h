#pragma once
#include "Misc/Guid.h"
struct Forja_Versoes { static TMap<FGuid, int32>& Registradas() { static TMap<FGuid, int32> V; return V; } };
class FCustomVersionRegistration // doc: Runtime/Core/FCustomVersionRegistration
{
public:
    FCustomVersionRegistration(FGuid InKey, int32 Version, const TCHAR* InFriendlyName) { Forja_Versoes::Registradas().Add(InKey, Version); }
};
