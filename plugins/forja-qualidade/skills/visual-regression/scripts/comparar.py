#!/usr/bin/env python3
"""Compara capturas de tela com as de referência e aponta onde a imagem mudou. Só biblioteca padrão.

Uso:
  python3 comparar.py referencia/ atual/ [--saida diferencas/] [--limite 0.5] [--tolerancia 12]
  python3 comparar.py a.png b.png
  python3 comparar.py --teste

--limite: porcentagem máxima de pixels diferentes. --tolerancia: diferença por canal (0 a 255) ignorada.
"""
import argparse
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


def comparar(a, b, tolerancia=12, saida=None):
    """Devolve dict com a porcentagem de pixels que mudaram e a caixa que os contém."""
    (w, h, p), (w2, h2, q) = ler_png(a), ler_png(b)
    if (w, h) != (w2, h2):
        return dict(mudou=100.0, motivo=f"tamanho {w}x{h} virou {w2}x{h2}", caixa=None)
    n, x0, y0, x1, y1 = 0, w, h, -1, -1
    mapa = bytearray(len(p)) if saida else None
    for y in range(h):
        la, lb = p[y * w * 4:(y + 1) * w * 4], q[y * w * 4:(y + 1) * w * 4]
        if la == lb and not saida:
            continue
        for x in range(w):
            i = x * 4
            dif = max(abs(la[i + k] - lb[i + k]) for k in range(4))
            o = y * w * 4 + i
            if dif > tolerancia:
                n += 1
                x0, y0, x1, y1 = min(x0, x), min(y0, y), max(x1, x), max(y1, y)
                if saida:
                    mapa[o:o + 4] = b"\xff\x20\x60\xff"
            elif saida:
                c = 200 + (lb[i] + lb[i + 1] + lb[i + 2]) // 14  # a cena clara ao fundo ajuda a localizar
                mapa[o:o + 4] = bytes((min(255, c),) * 3 + (255,))
    if saida and n:
        gravar_png(saida, w, h, bytes(mapa))
    return dict(mudou=100 * n / (w * h), motivo=None, caixa=(x0, y0, x1, y1) if n else None)


def testar():
    with tempfile.TemporaryDirectory() as d:
        d = Path(d)
        w, h = 40, 30
        base = bytearray(b"\x40\x80\xc0\xff" * (w * h))
        gravar_png(d / "a.png", w, h, bytes(base))
        assert ler_png(d / "a.png") == (w, h, bytes(base)), "leitura e gravação não batem"
        assert comparar(d / "a.png", d / "a.png")["mudou"] == 0
        ruido = bytes(min(255, v + 5) if i % 4 != 3 else v for i, v in enumerate(base))
        gravar_png(d / "r.png", w, h, ruido)
        assert comparar(d / "a.png", d / "r.png")["mudou"] == 0, "deveria tolerar ruído pequeno"
        for y in range(10, 16):
            for x in range(5, 15):
                base[(y * w + x) * 4] = 255
        gravar_png(d / "b.png", w, h, bytes(base))
        r = comparar(d / "a.png", d / "b.png", saida=d / "dif.png")
        assert abs(r["mudou"] - 5) < 1e-9 and r["caixa"] == (5, 10, 14, 15) and (d / "dif.png").exists(), r
        # Um PNG com cada tipo de filtro, como os que o navegador grava.
        linhas, ant = b"", bytearray(12)
        cru = [bytearray((x * 7 + y * 13) % 256 for x in range(12)) for y in range(5)]
        for f, l in enumerate(cru):
            s = bytearray()
            for x in range(12):
                a, b, q = l[x - 3] if x >= 3 else 0, ant[x], ant[x - 3] if x >= 3 else 0
                pa, pb, pc = abs(b - q), abs(a - q), abs(a + b - 2 * q)
                s.append((l[x] - [0, a, b, (a + b) >> 1, a if pa <= pb and pa <= pc else b if pb <= pc else q][f]) & 255)
            linhas += bytes([f]) + s
            ant = l
        bl = lambda t, c: struct.pack(">I", len(c)) + t + c + struct.pack(">I", zlib.crc32(t + c))
        (d / "f.png").write_bytes(b"\x89PNG\r\n\x1a\n" + bl(b"IHDR", struct.pack(">IIBBBBB", 4, 5, 8, 2, 0, 0, 0)) + bl(b"IDAT", zlib.compress(linhas)) + bl(b"IEND", b""))
        lido = ler_png(d / "f.png")[2]
        assert all(lido[(y * 4 + x) * 4 + k] == cru[y][x * 3 + k] for y in range(5) for x in range(4) for k in range(3)), "filtro de PNG errado"
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("referencia", nargs="?")
    p.add_argument("atual", nargs="?")
    p.add_argument("--saida")
    p.add_argument("--limite", type=float, default=0.5)
    p.add_argument("--tolerancia", type=int, default=12)
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    if not a.atual:
        p.error("informe referência e atual (arquivos ou pastas)")
    r, t = Path(a.referencia), Path(a.atual)
    pares = [(f, t / f.name) for f in sorted(r.glob("*.png"))] if r.is_dir() else [(r, t)]
    if not pares:
        p.error("nenhum PNG na pasta de referência")
    if a.saida:
        Path(a.saida).mkdir(parents=True, exist_ok=True)
    falhas = 0
    for ref, atual in pares:
        if not atual.exists():
            print(f"FALHA {ref.name}: captura atual não existe")
            falhas += 1
            continue
        x = comparar(ref, atual, a.tolerancia, Path(a.saida) / ref.name if a.saida else None)
        ruim = x["mudou"] > a.limite
        falhas += ruim
        print(f"{'FALHA' if ruim else 'ok   '} {ref.name}: {x['mudou']:.2f}% mudou" + (f", região {x['caixa']}" if x["caixa"] else "") + (f" ({x['motivo']})" if x["motivo"] else ""))
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.exit(main())
