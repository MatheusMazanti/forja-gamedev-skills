#pragma once
#include "NiagaraComponentPoolMethodEnum.h"
#include "NiagaraSystem.h"
class UNiagaraComponent;
class UNiagaraFunctionLibrary : public UObject // doc: Plugins/Niagara/UNiagaraFunctionLibrary
{
public:
    static UNiagaraComponent* SpawnSystemAtLocation(const UObject* WorldContextObject, UNiagaraSystem* SystemTemplate, FVector Location, FRotator Rotation = FRotator::ZeroRotator, FVector Scale = FVector(1.), bool bAutoDestroy = true, bool bAutoActivate = true, ENCPoolMethod PoolingMethod = ENCPoolMethod::None, bool bPreCullCheck = true);
};
