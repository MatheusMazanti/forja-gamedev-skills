#pragma once
#include "UObject.h"
class FLifetimeProperty {};
enum ELifetimeCondition : int { COND_None, COND_InitialOnly, COND_OwnerOnly, COND_SkipOwner, COND_SimulatedOnly, COND_AutonomousOnly, COND_SimulatedOrPhysics, COND_InitialOrOwner, COND_Custom, COND_Never };
#define DOREPLIFETIME(c, v) do { (void)&c::v; OutLifetimeProps.Add(FLifetimeProperty()); } while (0)
#define DOREPLIFETIME_CONDITION(c, v, cond) do { (void)&c::v; (void)(cond); OutLifetimeProps.Add(FLifetimeProperty()); } while (0)
