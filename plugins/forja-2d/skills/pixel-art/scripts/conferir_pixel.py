#!/usr/bin/env python3
"""Confere sprites de pixel art: escala falsa, cores demais, borda borrada e tamanho fora da grade.

Uso:
  python3 conferir_pixel.py sprites/*.png [--cores 32] [--grade 16]
  python3 conferir_pixel.py --teste
"""
import argparse
import math
import struct
import sys
import tempfile
import zlib
from pathlib import Path


def ler_png(caminho):
    """Devolve (largura, altura, pixels RGBA em bytes). PNG de 8 bits sem entrelaçamento."""
    d = Path(caminho).read_bytes()
    if d[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"{caminho}: não é PNG")
    i, idat, paleta, alfa = 8, b"", None, b""
    while i < len(d):
        n, tipo = struct.unpack(">I4s", d[i:i + 8])
        corpo = d[i + 8:i + 8 + n]
        if tipo == b"IHDR":
            w, h, bits, cor, _, _, entre = struct.unpack(">IIBBBBB", corpo)
            if bits != 8 or entre:
                raise ValueError(f"{caminho}: só PNG de 8 bits, sem entrelaçamento")
        elif tipo == b"PLTE":
            paleta = corpo
        elif tipo == b"tRNS":
            alfa = corpo
        elif tipo == b"IDAT":
            idat += corpo
        i += 12 + n
    c = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}[cor]
    cru, passo, ant, linhas = zlib.decompress(idat), w * c, bytearray(w * c), []
    for y in range(h):
        f, l = cru[y * (passo + 1)], bytearray(cru[y * (passo + 1) + 1:(y + 1) * (passo + 1)])
        for x in range(passo) if f else ():
            a, b, q = l[x - c] if x >= c else 0, ant[x], ant[x - c] if x >= c else 0
            if f == 1:
                p = a
            elif f == 2:
                p = b
            elif f == 3:
                p = (a + b) >> 1
            else:
                pa, pb, pc = abs(b - q), abs(a - q), abs(a + b - 2 * q)
                p = a if pa <= pb and pa <= pc else b if pb <= pc else q
            l[x] = (l[x] + p) & 255
        linhas.append(l)
        ant = l
    px = bytearray(b"\xff" * (w * h * 4))
    for y, l in enumerate(linhas):
        o = y * w * 4
        if cor in (2, 6):
            for k in range(c):
                px[o + k:o + w * 4:4] = l[k::c]
        elif cor in (0, 4):
            for k in range(3):
                px[o + k:o + w * 4:4] = l[0::c]
            if cor == 4:
                px[o + 3:o + w * 4:4] = l[1::2]
        else:
            for x, v in enumerate(l):
                px[o + x * 4:o + x * 4 + 4] = paleta[v * 3:v * 3 + 3] + bytes([alfa[v] if v < len(alfa) else 255])
    return w, h, bytes(px)


def gravar_png(caminho, w, h, px):
    bloco = lambda t, c: struct.pack(">I", len(c)) + t + c + struct.pack(">I", zlib.crc32(t + c))
    cru = b"".join(b"\0" + px[y * w * 4:(y + 1) * w * 4] for y in range(h))
    Path(caminho).write_bytes(b"\x89PNG\r\n\x1a\n" + bloco(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)) + bloco(b"IDAT", zlib.compress(cru, 6)) + bloco(b"IEND", b""))


def escala(w, h, px):
    """Maior k em que a imagem é formada por blocos k por k de uma cor só. 1 = pixels de verdade."""
    k = math.gcd(w, h)
    linha = lambda y: px[y * w * 4:(y + 1) * w * 4]
    for y in range(1, h):
        if linha(y) != linha(y - 1):
            k = math.gcd(k, y)
    for y in range(h):
        l = linha(y)
        for x in range(1, w):
            if l[x * 4:x * 4 + 4] != l[x * 4 - 4:x * 4]:
                k = math.gcd(k, x)
        if k == 1:
            break
    return max(1, k)


def conferir(caminho, max_cores=32, grade=16):
    w, h, px = ler_png(caminho)
    pixels = [px[i:i + 4] for i in range(0, len(px), 4)]
    cores = {p for p in pixels if p[3]}
    semi = sum(1 for p in pixels if 0 < p[3] < 255)
    k, erros, avisos = escala(w, h, px), [], []
    if len(cores) <= 1:
        k = 1
    if k > 1:
        erros.append(f"ampliada {k}x: salve em {w // k}x{h // k} e deixe a engine ampliar")
    if len(cores) > max_cores:
        erros.append(f"{len(cores)} cores (máximo {max_cores}): sinal de borrão, redução suave ou imagem de IA sem limpeza")
    if semi > 0.02 * len(pixels):
        avisos.append(f"{semi} pixels semitransparentes: borda suavizada")
    if (w // k) % grade or (h // k) % grade:
        avisos.append(f"{w // k}x{h // k} não é múltiplo de {grade}")
    return dict(erros=erros, avisos=avisos, cores=len(cores), escala=k, tamanho=(w, h))


def testar():
    with tempfile.TemporaryDirectory() as d:
        d = Path(d)
        pal = [b"\x10\x10\x20\xff", b"\xe0\x40\x40\xff", b"\xf0\xd0\x60\xff", b"\0\0\0\0"]
        base = [[pal[(x * 7 + y * 5 + x * y) % 4] for x in range(16)] for y in range(16)]
        gravar_png(d / "a.png", 16, 16, b"".join(b"".join(l) for l in base))
        r = conferir(d / "a.png")
        assert not r["erros"] and not r["avisos"] and r["cores"] == 3 and r["escala"] == 1, r
        gravar_png(d / "b.png", 64, 64, b"".join(b"".join(p * 4 for p in l) * 4 for l in base))
        assert "ampliada 4x" in conferir(d / "b.png")["erros"][0]
        gravar_png(d / "c.png", 16, 16, bytes(v for y in range(16) for x in range(16) for v in (x * 16, y * 16, x * y, 255)))
        assert "cores" in conferir(d / "c.png")["erros"][0]
        gravar_png(d / "e.png", 16, 16, b"".join(b"".join((p[:3] + b"\x80" if (x + y) % 3 == 0 and p[3] else p) for x, p in enumerate(l)) for y, l in enumerate(base)))
        assert "semitransparentes" in conferir(d / "e.png")["avisos"][0]
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivos", nargs="*")
    p.add_argument("--cores", type=int, default=32)
    p.add_argument("--grade", type=int, default=16)
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    if not a.arquivos:
        p.error("informe ao menos um PNG")
    falhou = False
    for f in a.arquivos:
        try:
            r = conferir(f, a.cores, a.grade)
        except ValueError as e:
            print(f"ERRO  {e}")
            falhou = True
            continue
        print(f"{f}: {r['tamanho'][0]}x{r['tamanho'][1]}, {r['cores']} cores")
        for e in r["erros"]:
            print(f"  ERRO  {e}")
        for e in r["avisos"]:
            print(f"  AVISO {e}")
        falhou |= bool(r["erros"])
    return 1 if falhou else 0


if __name__ == "__main__":
    sys.exit(main())
