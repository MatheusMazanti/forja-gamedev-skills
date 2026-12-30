#pragma once
#include "CoreMinimal.h"
struct FCrc // doc: Runtime/Core/FCrc
{
    static uint32 MemCrc32(const void* Data, int32 Length, uint32 CRC = 0) // CRC-32 comum
    {
        const uint8* P = static_cast<const uint8*>(Data); CRC = ~CRC;
        for (int32 i = 0; i < Length; i++) { CRC ^= P[i]; for (int32 k = 0; k < 8; k++) { CRC = (CRC >> 1) ^ (0xEDB88320u & (0u - (CRC & 1u))); } }
        return ~CRC;
    }
};
