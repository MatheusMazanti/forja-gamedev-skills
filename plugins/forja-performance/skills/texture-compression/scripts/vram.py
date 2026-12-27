#!/usr/bin/env python3
"""Calcula quanto uma textura ocupa na memória de vídeo, por formato.

Uso:
  python3 vram.py 2048x2048                 (uma textura, todos os formatos)
  python3 vram.py --pasta assets/           (soma os PNG da pasta: tamanho em disco contra VRAM)
  python3 vram.py --teste
"""
import argparse
import struct
import sys
from pathlib import Path

# bytes por bloco e lado do bloco em pixels
FORMATOS = {
    "RGBA8 (PNG, JPG, WebP, AVIF)": (4, 1),
    "BC7 / ASTC 4x4 / ETC2 RGBA": (16, 4),
    "BC1 / ETC2 RGB": (8, 4),
    "BC5 (normal map)": (16, 4),
    "ASTC 6x6": (16, 6),
    "ASTC 8x8": (16, 8),
}


def vram(w, h, bloco, lado, mipmaps=True):
    total = 0
    while True:
        total += -(-w // lado) * -(-h // lado) * bloco
        if not mipmaps or (w == 1 and h == 1):
            return total
        w, h = max(1, w // 2), max(1, h // 2)


def tamanho_png(caminho):
    with open(caminho, "rb") as f:
        cab = f.read(24)
    if cab[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    return struct.unpack(">II", cab[16:24])


def mb(n):
    return f"{n / 1048576:.2f} MB"


def testar():
    assert vram(4, 4, 4, 1, False) == 64
    assert vram(2048, 2048, 4, 1, False) == 16 * 1048576
    assert abs(vram(2048, 2048, 4, 1) / (16 * 1048576) - 4 / 3) < 0.001, "mipmaps somam um terço"
    assert vram(2048, 2048, 16, 4, False) * 4 == vram(2048, 2048, 4, 1, False), "BC7 ocupa um quarto"
    assert vram(5, 5, 16, 4, False) == 64, "bloco incompleto conta inteiro"
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("tamanho", nargs="?", help="LxA, por exemplo 2048x1024")
    p.add_argument("--pasta")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    if a.pasta:
        disco = cru = bc7 = n = 0
        for arq in sorted(Path(a.pasta).rglob("*.png")):
            t = tamanho_png(arq)
            if t:
                n += 1
                disco += arq.stat().st_size
                cru += vram(*t, 4, 1)
                bc7 += vram(*t, 16, 4)
        print(f"{n} PNG: {mb(disco)} em disco, {mb(cru)} de VRAM sem compressão, {mb(bc7)} em BC7/ASTC 4x4")
        return
    if not a.tamanho:
        p.error("informe LxA ou --pasta")
    w, h = map(int, a.tamanho.lower().split("x"))
    for nome, (b, l) in FORMATOS.items():
        print(f"{nome:32} {mb(vram(w, h, b, l)):>10}")


if __name__ == "__main__":
    sys.exit(main())
