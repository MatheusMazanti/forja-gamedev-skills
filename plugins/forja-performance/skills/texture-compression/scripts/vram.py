#!/usr/bin/env python3
"""Calcula quanto uma textura ocupa na memória de vídeo, por formato.

Uso:
  python3 vram.py 2048x2048                 (uma textura, todos os formatos)
  python3 vram.py --pasta assets/           (soma as texturas da pasta: disco contra VRAM)
  python3 vram.py --teste

--pasta lê o cabeçalho de PNG, JPG, WebP, AVIF, GIF, BMP, TGA, PSD, HDR, EXR, KTX2, DDS e ASTC, e lista o que não soube ler.
Imagem comum conta como RGBA de 8 bits com mipmaps, que é como ela chega à placa. HDR e EXR contam como half float.
KTX2, DDS e ASTC contam no formato em que já estão.
"""
import argparse
import re
import struct
import sys
import tempfile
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
EXTENSOES = set(".png .jpg .jpeg .jpe .webp .avif .gif .bmp .tga .psd .hdr .exr .ktx2 .dds .astc .ktx .basis .tif .tiff .pvr .svg .jxl".split())
ASTC = [(4, 4), (5, 4), (5, 5), (6, 5), (6, 6), (8, 5), (8, 6), (8, 8), (10, 5), (10, 6), (10, 8), (10, 10), (12, 10), (12, 12)]
RGBA8, HALF = (4, 1, 1), (8, 1, 1)


def vram(w, h, bloco, lado, mipmaps=True, lado_y=None, niveis=None):
    """niveis: quantos mipmaps o arquivo traz. Sem isso, conta a cadeia inteira, ou só o nível 0 com mipmaps=False."""
    total, n = 0, niveis or (99 if mipmaps else 1)
    while True:
        total, n = total + -(-w // lado) * -(-h // (lado_y or lado)) * bloco, n - 1
        if n == 0 or (w == 1 and h == 1):
            return total
        w, h = max(1, w // 2), max(1, h // 2)


def ler_jpg(f):
    f.seek(2)
    while True:
        marca = f.read(2)
        if len(marca) < 2 or marca[0] != 0xFF:
            return None
        if marca[1] == 0xFF:  # byte de enchimento
            f.seek(-1, 1)
            continue
        if marca[1] == 0x01 or 0xD0 <= marca[1] <= 0xD8:
            continue
        tam = struct.unpack(">H", f.read(2))[0]
        if 0xC0 <= marca[1] <= 0xCF and marca[1] not in (0xC4, 0xC8, 0xCC):  # SOF: o único bloco com o tamanho da imagem
            h, w = struct.unpack(">xHH", f.read(5))
            return w, h
        f.seek(tam - 2, 1)


def ler_webp(b):
    if b[12:16] == b"VP8X":
        return 1 + int.from_bytes(b[24:27], "little"), 1 + int.from_bytes(b[27:30], "little")
    if b[12:16] == b"VP8L":
        n = int.from_bytes(b[21:25], "little")
        return 1 + (n & 0x3FFF), 1 + (n >> 14 & 0x3FFF)
    w, h = struct.unpack("<HH", b[26:30])
    return w & 0x3FFF, h & 0x3FFF


def ler_ktx2(b):
    fmt, _, w, h, _, camadas, faces, niveis = struct.unpack("<8I", b[12:44])
    if fmt == 0:  # Basis Universal: vira BC7, ASTC 4x4 ou ETC2 RGBA na carga
        bloco = (16, 4, 4)
    elif 157 <= fmt <= 184:
        bloco = (16, *ASTC[(fmt - 157) // 2])
    elif 131 <= fmt <= 156:  # BC1 a BC7, ETC2 e EAC
        bloco = (8 if fmt <= 134 or fmt in (139, 140, 147, 148, 149, 150, 153, 154) else 16, 4, 4)
    else:
        bloco = {9: (1, 1, 1), 15: (1, 1, 1), 16: (2, 1, 1), 97: HALF, 109: (16, 1, 1)}.get(fmt, RGBA8)
    return w, max(1, h), bloco, niveis, max(1, camadas) * faces  # niveis 0: o jogo gera os mipmaps na carga


def ler_dds(b):
    h, w = struct.unpack("<II", b[12:20])
    niveis, codigo, bits = struct.unpack("<I", b[28:32])[0], b[84:88], struct.unpack("<I", b[88:92])[0]
    if codigo == b"DX10":
        dxgi = struct.unpack("<I", b[128:132])[0]
        bloco = (8 if 70 <= dxgi <= 72 or 79 <= dxgi <= 81 else 16, 4, 4) if 70 <= dxgi <= 84 or 94 <= dxgi <= 99 else HALF if dxgi == 10 else RGBA8
    elif codigo in (b"DXT1", b"ATI1", b"BC4U", b"BC4S"):
        bloco = (8, 4, 4)
    elif codigo in (b"DXT2", b"DXT3", b"DXT4", b"DXT5", b"ATI2", b"BC5U", b"BC5S"):
        bloco = (16, 4, 4)
    else:
        bloco = (max(1, bits // 8), 1, 1)
    return w, h, bloco, max(1, niveis), 6 if struct.unpack("<I", b[112:116])[0] & 0x200 else 1


def ler(caminho):
    """(largura, altura, (bytes, bloco x, bloco y), níveis, faces) pelo conteúdo, e não pela extensão. None se não reconhecer."""
    comum = lambda t, bloco=RGBA8: (*t, bloco, 0, 1) if t and min(t) > 0 else None
    with open(caminho, "rb") as f:
        b = f.read(65536)
        try:
            if b[:8] == b"\x89PNG\r\n\x1a\n":
                return comum(struct.unpack(">II", b[16:24]))
            if b[:2] == b"\xff\xd8":
                return comum(ler_jpg(f))
            if b[:4] == b"RIFF" and b[8:12] == b"WEBP":
                return comum(ler_webp(b))
            if b[:6] in (b"GIF87a", b"GIF89a"):
                return comum(struct.unpack("<HH", b[6:10]))
            if b[:2] == b"BM":
                w, h = struct.unpack("<ii", b[18:26])
                return comum((w, abs(h)))
            if b[:4] == b"8BPS":
                return comum(struct.unpack(">II", b[14:22])[::-1])
            if b[4:8] == b"ftyp" and b"ispe" in b:  # AVIF: a maior caixa ispe é a imagem; as outras são ladrilhos ou miniatura
                return comum(max((struct.unpack(">II", b[m.end() + 4:m.end() + 12]) for m in re.finditer(b"ispe", b)), key=lambda t: t[0] * t[1]))
            if b[:2] == b"#?":
                m = re.search(rb"[-+]Y (\d+) [-+]X (\d+)\n", b)
                return comum(m and (int(m[2]), int(m[1])), HALF)
            if b[:4] == b"\x76\x2f\x31\x01":
                x0, y0, x1, y1 = struct.unpack("<4i", b[b.index(b"dataWindow\0box2i\0") + 21:][:16])
                return comum((x1 - x0 + 1, y1 - y0 + 1), HALF)
            if b[:12] == b"\xabKTX 20\xbb\r\n\x1a\n":
                return ler_ktx2(b)
            if b[:4] == b"DDS ":
                return ler_dds(b)
            if b[:4] == b"\x13\xab\xa1\x5c":
                return int.from_bytes(b[7:10], "little"), int.from_bytes(b[10:13], "little"), (16, b[4], b[5]), 1, 1
            # TGA não tem assinatura: só aceita pela extensão e com campos plausíveis
            if Path(caminho).suffix.lower() == ".tga" and b[2] in (1, 2, 3, 9, 10, 11) and b[16] in (8, 15, 16, 24, 32):
                return comum(struct.unpack("<HH", b[12:16]))
        except (struct.error, ValueError, IndexError):
            pass
    return None


def auditar(pasta):
    pasta = Path(pasta)
    if not pasta.is_dir():
        sys.exit(f"pasta inexistente: {pasta}")
    r = dict(n=0, disco=0, hoje=0, bc7=0, por_tipo={}, ignorados=[])
    for arq in sorted(p for p in pasta.rglob("*") if p.is_file() and p.suffix.lower() in EXTENSOES):
        t = ler(arq)
        if not t:
            r["ignorados"].append(str(arq.relative_to(pasta)))
            continue
        w, h, (bloco, lx, ly), niveis, faces = t
        hoje = vram(w, h, bloco, lx, lado_y=ly, niveis=niveis or None) * faces
        r["n"] += 1
        r["disco"] += arq.stat().st_size
        r["hoje"] += hoje
        r["bc7"] += vram(w, h, 16, 4) * faces if lx == 1 else hoje  # quem já está em blocos não muda
        r["por_tipo"][arq.suffix.lower()[1:]] = r["por_tipo"].get(arq.suffix.lower()[1:], 0) + 1
    if not r["n"]:
        sys.exit(f"nenhuma textura lida em {pasta}" + (f" ({len(r['ignorados'])} em formato que este script não lê)" if r["ignorados"] else ""))
    return r


def mb(n):
    return f"{n / 1048576:.2f} MB"


def testar():
    assert vram(4, 4, 4, 1, False) == 64
    assert vram(2048, 2048, 4, 1, False) == 16 * 1048576
    assert abs(vram(2048, 2048, 4, 1) / (16 * 1048576) - 4 / 3) < 0.001, "mipmaps somam um terço"
    assert vram(2048, 2048, 16, 4, False) * 4 == vram(2048, 2048, 4, 1, False), "BC7 ocupa um quarto"
    tabela = [round(vram(2048, 2048, *formato) / 1048576, 1) for formato in FORMATOS.values()]
    assert tabela == [21.3, 5.3, 2.7, 5.3, 2.4, 1.3], f"a tabela de formatos do SKILL.md não bate com a conta: {tabela}"
    assert vram(5, 5, 16, 4, False) == 64, "bloco incompleto conta inteiro"
    assert vram(512, 512, 16, 4, niveis=2) == 262144 + 65536, "conta só os mipmaps que o arquivo traz"

    u16, u32 = (lambda *v: struct.pack(f"<{len(v)}H", *v)), (lambda *v: struct.pack(f"<{len(v)}I", *v))
    ispe = lambda w, h: b"\0\0\0\x14ispe\0\0\0\0" + struct.pack(">II", w, h)
    ktx2 = lambda fmt, niveis, faces=1: b"\xabKTX 20\xbb\r\n\x1a\n" + u32(fmt, 1, 640, 360, 0, 0, faces, niveis, 0) + bytes(40)
    dds = lambda codigo, extra=b"": b"DDS " + u32(124, 0, 360, 640, 0, 0, 10) + bytes(44) + u32(32, 4) + codigo + u32(0) + bytes(36) + extra
    amostras = {  # cabeçalhos mínimos de uma imagem 640 x 360
        "a.png": b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR" + struct.pack(">II", 640, 360),
        "b.JPG": b"\xff\xd8\xff\xe1\x00\x08Exif\0\0\xff\xff\xc2\x00\x11\x08" + struct.pack(">HH", 360, 640),
        "c.webp": b"RIFF\0\0\0\0WEBPVP8X" + bytes(8) + (639).to_bytes(3, "little") + (359).to_bytes(3, "little"),
        "d.webp": b"RIFF\0\0\0\0WEBPVP8L\0\0\0\0\x2f" + (639 | 359 << 14).to_bytes(4, "little"),
        "e.webp": b"RIFF\0\0\0\0WEBPVP8 " + bytes(7) + b"\x9d\x01\x2a" + u16(640, 360),
        "f.avif": b"\0\0\0\x1cftypavif" + ispe(64, 36) + ispe(640, 360),
        "g.gif": b"GIF89a" + u16(640, 360),
        "h.bmp": b"BM" + bytes(16) + struct.pack("<ii", 640, -360),
        "i.tga": bytes([0, 0, 10]) + bytes(9) + u16(640, 360) + bytes([32, 8]),
        "j.psd": b"8BPS\0\x01" + bytes(6) + b"\0\x03" + struct.pack(">II", 360, 640),
        "k.hdr": b"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 360 +X 640\n",
        "l.exr": b"\x76\x2f\x31\x01\x02\0\0\0dataWindow\0box2i\0" + u32(16) + struct.pack("<4i", 0, 0, 639, 359),
        "m.ktx2": ktx2(0, 10), "n.ktx2": ktx2(165, 1), "o.ktx2": ktx2(131, 10, 6), "p.ktx2": ktx2(37, 0),
        "q.dds": dds(b"DXT1"), "r.dds": dds(b"DX10", u32(98)),
        "s.astc": b"\x13\xab\xa1\x5c\x08\x08\x01" + (640).to_bytes(3, "little") + (360).to_bytes(3, "little") + b"\x01\0\0",
    }
    cadeia, um = (lambda b, l=1: vram(640, 360, b, l)), (lambda b, l: vram(640, 360, b, l, False))
    esperado = {"k.hdr": cadeia(8), "l.exr": cadeia(8), "m.ktx2": cadeia(16, 4), "n.ktx2": um(16, 6), "o.ktx2": cadeia(8, 4) * 6,
                "q.dds": cadeia(8, 4), "r.dds": cadeia(16, 4), "s.astc": um(16, 8)}
    ja_em_blocos = {"m.ktx2", "n.ktx2", "o.ktx2", "q.dds", "r.dds", "s.astc"}
    with tempfile.TemporaryDirectory() as pasta:
        for nome, conteudo in amostras.items():
            sub = Path(pasta, Path(nome).stem)
            sub.mkdir()
            (sub / nome).write_bytes(conteudo)
            try:
                hoje, bc7 = (auditar(sub)[k] for k in ("hoje", "bc7"))
            except SystemExit as e:
                raise AssertionError(f"a auditoria lê {Path(nome).suffix.lower()} pelo cabeçalho: {e}")
            assert hoje == esperado.get(nome, cadeia(4)), f"a auditoria lê {Path(nome).suffix.lower()} pelo cabeçalho: {nome} deu {hoje}"
            assert bc7 == (hoje if nome in ja_em_blocos else cadeia(16, 4)), f"a soma com tudo em BC7 está errada: {nome} deu {bc7}"
        Path(pasta, "z.svg").write_text("<svg/>")
        r = auditar(pasta)
        assert r["n"] == len(amostras) and r["ignorados"] == ["z.svg"], f"o que não foi lido aparece no aviso: {r['ignorados']}"
        vazia = Path(pasta, "vazia")
        vazia.mkdir()
        for alvo in (vazia, Path(pasta, "nao-existe")):
            try:
                auditar(alvo)
            except SystemExit as e:
                assert e.code not in (0, None), "pasta vazia ou inexistente é erro"
            else:
                raise AssertionError("pasta vazia ou inexistente é erro")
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
        r = auditar(a.pasta)
        tipos = ", ".join(f"{n} {t}" for t, n in sorted(r["por_tipo"].items(), key=lambda x: -x[1]))
        print(f"{r['n']} texturas ({tipos}): {mb(r['disco'])} em disco, {mb(r['hoje'])} de VRAM hoje, {mb(r['bc7'])} com tudo em BC7/ASTC 4x4")
        if r["ignorados"]:
            print(f"fora da conta, {len(r['ignorados'])} que este script não lê: {', '.join(r['ignorados'][:10])}{'...' if len(r['ignorados']) > 10 else ''}")
        return
    if not a.tamanho:
        p.error("informe LxA ou --pasta")
    w, h = map(int, a.tamanho.lower().split("x"))
    for nome, (b, l) in FORMATOS.items():
        print(f"{nome:32} {mb(vram(w, h, b, l)):>10}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
