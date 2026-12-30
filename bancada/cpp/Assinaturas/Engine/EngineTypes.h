#pragma once
#include "UObject.h"
enum class EAutoPossessAI : uint8 { Disabled, PlacedInWorld, Spawned, PlacedInWorldOrSpawned }; // doc: Runtime/Engine/EAutoPossessAI
enum ENetMode : int { NM_Standalone, NM_DedicatedServer, NM_ListenServer, NM_Client, NM_MAX }; // doc: Runtime/Engine/ENetMode
namespace ECollisionEnabled { enum Type : int { NoCollision, QueryOnly, PhysicsOnly, QueryAndPhysics, ProbeOnly, QueryAndProbe }; } // lido em Runtime/Engine/ECollisionEnabled__Type
enum class ETeleportType : uint8 { None, TeleportPhysics, ResetPhysics }; // doc: Runtime/Engine/ETeleportType
