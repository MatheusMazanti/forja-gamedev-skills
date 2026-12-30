#pragma once
#include "UObject.h"
#include "UObject/Class.h"
#include "UObject/CoreNet.h"
// As duas funções de marcar mudam os contadores, como a página descreve: assim o teste percebe quem esqueceu de chamá-las. A rede não existe aqui.
struct FFastArraySerializer;
struct FFastArraySerializerItem // doc: Runtime/NetCore/FFastArraySerializerItem
{
    int32 ReplicationID = INDEX_NONE;
    int32 ReplicationKey = INDEX_NONE;
};
struct FFastArraySerializer // doc: Runtime/NetCore/FFastArraySerializer
{
    int32 IDCounter = 0;
    int32 ArrayReplicationKey = 0;
    void MarkItemDirty(FFastArraySerializerItem& Item) { if (Item.ReplicationID == INDEX_NONE) { Item.ReplicationID = ++IDCounter; } Item.ReplicationKey++; MarkArrayDirty(); }
    void MarkArrayDirty() { ArrayReplicationKey++; }
    template <class Type, class SerializerType> static bool FastArrayDeltaSerialize(TArray<Type>& Items, FNetDeltaSerializeInfo& Parms, SerializerType& ArraySerializer) { return true; }
};
