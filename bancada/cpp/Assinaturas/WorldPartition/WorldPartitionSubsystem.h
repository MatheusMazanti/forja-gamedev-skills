#pragma once
#include "Subsystems/WorldSubsystem.h"
enum class EWorldPartitionRuntimeCellState : uint8; struct FWorldPartitionStreamingQuerySource;
class UWorldPartitionSubsystem : public UTickableWorldSubsystem // doc: Runtime/Engine/UWorldPartitionSubsystem
{
public:
    bool IsStreamingCompleted(EWorldPartitionRuntimeCellState QueryState, const TArray<FWorldPartitionStreamingQuerySource>& QuerySources, bool bExactState) const;
};
