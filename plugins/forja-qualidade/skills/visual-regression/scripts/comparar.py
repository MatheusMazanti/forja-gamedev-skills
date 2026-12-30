#!/usr/bin/env python3
"""Compara capturas de tela com as de referência e aponta onde a imagem mudou. Só biblioteca padrão.

Uso:
  python3 comparar.py referencia/ atual/ [--saida diferencas/] [--pixels 20] [--tolerancia 4]
  python3 comparar.py referencia-3d/ atual-3d/ --limite 0.5 --tolerancia 12
  python3 comparar.py a.png b.png
  python3 comparar.py --teste

--pixels: quantos pixels podem mudar (padrão: 20). --limite: o mesmo em porcentagem da imagem, no lugar de --pixels.
--tolerancia: diferença por canal (0 a 255) ignorada (padrão: 4).
"""
import argparse
import contextlib
import io
import random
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


def comparar(a, b, tolerancia=4, saida=None):
    """Devolve dict com quantos pixels mudaram, a porcentagem e a caixa que os contém."""
    (w, h, p), (w2, h2, q) = ler_png(a), ler_png(b)
    if (w, h) != (w2, h2):
        return dict(pixels=w * h, mudou=100.0, motivo=f"tamanho {w}x{h} virou {w2}x{h2}", caixa=None)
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
    return dict(pixels=n, mudou=100 * n / (w * h), motivo=None, caixa=(x0, y0, x1, y1) if n else None)


def testar():
    with tempfile.TemporaryDirectory() as d:
        d = Path(d)
        w, h = 40, 30
        base = bytearray(b"\x40\x80\xc0\xff" * (w * h))
        gravar_png(d / "a.png", w, h, bytes(base))
        assert ler_png(d / "a.png") == (w, h, bytes(base)), "leitura e gravação não batem"
        assert comparar(d / "a.png", d / "a.png")["mudou"] == 0
        ruido = bytes(min(255, v + 3) if i % 4 != 3 else v for i, v in enumerate(base))
        gravar_png(d / "r.png", w, h, ruido)
        assert comparar(d / "a.png", d / "r.png")["mudou"] == 0, "deveria tolerar ruído pequeno"
        for y in range(10, 16):
            for x in range(5, 15):
                base[(y * w + x) * 4] = 255
        gravar_png(d / "b.png", w, h, bytes(base))
        r = comparar(d / "a.png", d / "b.png", saida=d / "dif.png")
        assert abs(r["mudou"] - 5) < 1e-9 and (d / "dif.png").exists(), r
        assert r["caixa"] == (5, 10, 14, 15), f"não apontou a região que mudou: {r['caixa']}"
        # Um PNG de cada tipo de cor, com os cinco filtros de linha, como os que o navegador e a engine gravam.
        sorte, larg, alt = random.Random(1), 6, 10
        paleta, transp = bytes(sorte.randrange(256) for _ in range(48)), bytes((0, 128))
        bl = lambda t, c: struct.pack(">I", len(c)) + t + c + struct.pack(">I", zlib.crc32(t + c))
        rgba = {0: lambda p: (*p * 3, 255), 2: lambda p: (*p, 255), 3: lambda p: (*paleta[p[0] * 3:p[0] * 3 + 3], transp[p[0]] if p[0] < 2 else 255), 4: lambda p: (*p[:1] * 3, p[1]), 6: tuple}
        for cor, c in ((0, 1), (2, 3), (3, 1), (4, 2), (6, 4)):
            cru = [bytes(sorte.randrange(16 if cor == 3 else 256) for _ in range(larg * c)) for _ in range(alt)]
            linhas, ant = b"", bytes(larg * c)
            for y, l in enumerate(cru):
                f, s = y % 5, bytearray()
                for x in range(larg * c):
                    a, b, q = l[x - c] if x >= c else 0, ant[x], ant[x - c] if x >= c else 0
                    paeth = min((a, b, q), key=lambda v: abs(a + b - q - v))  # no empate, vale a ordem: esquerda, cima, canto
                    s.append((l[x] - (0, a, b, (a + b) // 2, paeth)[f]) & 255)
                linhas, ant = linhas + bytes([f]) + s, l
            (d / "f.png").write_bytes(b"\x89PNG\r\n\x1a\n" + bl(b"IHDR", struct.pack(">IIBBBBB", larg, alt, 8, cor, 0, 0, 0)) + (bl(b"PLTE", paleta) + bl(b"tRNS", transp) if cor == 3 else b"") + bl(b"IDAT", zlib.compress(linhas)) + bl(b"IEND", b""))
            certo = bytes(v for l in cru for x in range(larg) for v in rgba[cor](l[x * c:x * c + c]))
            assert ler_png(d / "f.png") == (larg, alt, certo), f"leu errado um PNG de tipo {cor}"
        (d / "f.png").write_bytes(b"GIF89a")
        try:
            ler_png(d / "f.png")
            raise AssertionError("aceitou um arquivo que não é PNG")
        except ValueError:
            pass
        # Os defeitos que uma pessoa vê e a porcentagem esconde, em 1280x720 e com os limites padrão.
        W, H, fundo = 1280, 720, b"\x1d\x27\x33\xff"

        def tela(nome, *caixas):
            px = bytearray(fundo * (W * H))
            for x, y, larg, alt, cor in caixas:
                for l in range(y, y + alt):
                    px[(l * W + x) * 4:(l * W + x + larg) * 4] = cor * larg
            gravar_png(d / nome, W, H, bytes(px))
            return str(d / nome)

        azul, cinza, vermelho = b"\x2f\x4a\x68\xff", b"\x23\x2e\x3b\xff", b"\xcc\x33\x33\xff"
        botao, sutil, icone = (600, 430, 160, 44, azul), (800, 600, 120, 36, cinza), (100, 20, 24, 24, vermelho)
        certa = tela("certa.png", botao, sutil, icone)
        with contextlib.redirect_stdout(io.StringIO()):
            assert main([certa, tela("igual.png", botao, sutil, icone)]) == 0, "acusou tela igual"
            assert main([certa, tela("b3.png", (603, *botao[1:]), sutil, icone)]) == 1, "botão liso movido 3 px passou no limite padrão"
            assert main([certa, tela("s3.png", botao, (803, *sutil[1:]), icone)]) == 1, "botão quase da cor do fundo passou no limite padrão"
            assert main([certa, tela("i3.png", botao, sutil, (103, *icone[1:]))]) == 1, "ícone pequeno movido 3 px passou no limite padrão"
            assert main([certa, tela("i0.png", botao, sutil)]) == 1, "ícone pequeno que sumiu passou no limite padrão"
            assert main([certa, str(d / "i0.png"), "--limite", "0.5"]) == 0, "--limite deveria trocar pixels por porcentagem"
            assert main([certa, str(d / "i0.png"), "--limite", "0.05"]) == 1, "576 de 921600 pixels são 0,06%: acima do limite de 0,05%"
            (d / "ref").mkdir(), (d / "agora").mkdir()
            for nome in ("menu.png", "fase.png", "sumiu.png"):
                (d / "ref" / nome).write_bytes((d / "a.png").read_bytes())
            (d / "agora" / "menu.png").write_bytes((d / "a.png").read_bytes())
            (d / "agora" / "fase.png").write_bytes((d / "b.png").read_bytes())
        with contextlib.redirect_stdout(io.StringIO()) as saida:
            codigo = main([str(d / "ref"), str(d / "agora"), "--saida", str(d / "dif")])
        linhas = saida.getvalue().splitlines()
        falhou = [l for l in linhas if l.startswith("FALHA")]
        assert codigo == 1 and "FALHA fase.png: 60 pixels mudaram (5.00%), região (5, 10, 14, 15)" in linhas, f"a pasta não reprovou pela região que mudou: {falhou}"
        assert "FALHA sumiu.png: captura atual não existe" in linhas, f"captura que não foi feita passou: {falhou}"
        assert "ok    menu.png: 0 pixels mudaram (0.00%)" in linhas, f"acusou tela igual: {falhou}"
        w, h, mapa = ler_png(d / "dif" / "fase.png")
        rosa = [i for i in range(w * h) if mapa[i * 4:i * 4 + 3] == b"\xff\x20\x60"]
        assert len(rosa) == 60 and rosa[0] == 10 * w + 5, f"o mapa não pintou de rosa o que mudou: {len(rosa)} pixels"
        gravar_png(d / "agora" / "fase.png", 20, 20, bytes(1600))
        with contextlib.redirect_stdout(io.StringIO()) as saida:
            assert main([str(d / "ref" / "fase.png"), str(d / "agora" / "fase.png")]) == 1, "captura de outro tamanho passou"
        assert "tamanho 40x30 virou 20x20" in saida.getvalue(), "não disse que o tamanho mudou"
    print("ok")


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("referencia", nargs="?")
    p.add_argument("atual", nargs="?")
    p.add_argument("--saida")
    p.add_argument("--pixels", type=int)
    p.add_argument("--limite", type=float)
    p.add_argument("--tolerancia", type=int, default=4)
    p.add_argument("--teste", action="store_true")
    a = p.parse_args(argv)
    if a.teste:
        return testar()
    if not a.atual:
        p.error("informe referência e atual (arquivos ou pastas)")
    if a.pixels is None and a.limite is None:
        a.pixels = 20  # um botão de 44 px de altura movido 1 px muda 88; a mesma tela capturada de novo muda 0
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
        ruim = (a.pixels is not None and x["pixels"] > a.pixels) or (a.limite is not None and x["mudou"] > a.limite)
        falhas += ruim
        print(f"{'FALHA' if ruim else 'ok   '} {ref.name}: {x['pixels']} pixels mudaram ({x['mudou']:.2f}%)" + (f", região {x['caixa']}" if x["caixa"] else "") + (f" ({x['motivo']})" if x["motivo"] else ""))
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
