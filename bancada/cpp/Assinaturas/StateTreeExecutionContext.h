#pragma once
#include "StateTreeExecutionTypes.h"
struct FStateTreeExecutionContext // doc: Plugins/StateTreeModule/FStateTreeExecutionContext
{
    template <class T> typename T::FInstanceDataType& GetInstanceData(const T& Node) const { static typename T::FInstanceDataType D; return D; }
};
