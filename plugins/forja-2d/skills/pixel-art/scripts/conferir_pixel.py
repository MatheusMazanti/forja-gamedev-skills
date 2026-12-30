#!/usr/bin/env python3
"""Confere sprites de pixel art: sprite salvo ampliado, cores demais, borda borrada e tamanho fora da grade.

Uso:
  python3 conferir_pixel.py sprites/*.png [--cores 32] [--grade 16]
  python3 conferir_pixel.py --teste

Lê PNG de 1 a 16 bits, com ou sem paleta, sem entrelaçamento. Sai com código 1 se houver ERRO em algum arquivo.
A escala é medida no arquivo inteiro: um sprite ampliado no meio de uma folha com outros em tamanho real não aparece.
Só vira ERRO quando o desenho irregular prova a ampliação. Tijolo, grade e outros desenhos que se repetem viram AVISO.
"""
import argparse
import glob
import math
import random
import struct
import sys
import tempfile
import zlib
from pathlib import Path


def ler_png(caminho):
    """Devolve (largura, altura, pixels RGBA em bytes)."""
    d = Path(caminho).read_bytes()
    if d[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("não é PNG")
    i, idat, paleta, alfa = 8, b"", None, b""
    while i < len(d):
        n, tipo = struct.unpack(">I4s", d[i:i + 8])
        corpo = d[i + 8:i + 8 + n]
        if tipo == b"IHDR":
            w, h, bits, cor, _, _, entre = struct.unpack(">IIBBBBB", corpo)
            if entre:
                raise ValueError("PNG entrelaçado: salve sem Adam7 (interlace)")
        elif tipo == b"PLTE":
            paleta = corpo
        elif tipo == b"tRNS":
            alfa = corpo
        elif tipo == b"IDAT":
            idat += corpo
        i += 12 + n
    canais = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}[cor]
    passo, c = (w * canais * bits + 7) // 8, max(1, canais * bits // 8)  # bytes por linha e por pixel
    cru, ant, linhas = zlib.decompress(idat), bytearray(passo), []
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
    px, c = bytearray(b"\xff" * (w * h * 4)), canais
    for y, l in enumerate(linhas):
        o = y * w * 4
        if bits == 16:
            l = l[0::2]
        elif bits < 8:  # vários pixels no mesmo byte; é como o Pillow e o Aseprite gravam até 16 cores
            um = (1 << bits) - 1
            l = [v >> d & um for v in l for d in range(8 - bits, -1, -bits)][:w]
            if cor == 0:
                l = [v * 255 // um for v in l]
        if cor in (2, 6):
            for k in range(c):
                px[o + k:o + w * 4:4] = bytes(l[k::c])
        elif cor in (0, 4):
            for k in range(3):
                px[o + k:o + w * 4:4] = bytes(l[0::c])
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


AVISA, ACUSA = 13, 24  # bits de evidência. Com 13, a chance de coincidência é de uma em 8192; a 24, a varredura não acusou nenhum desenho legítimo
# Com margem em volta ou recortado, o tamanho do arquivo não diz a escala: testa as frações que alguém digitaria ao exportar.
FRACOES = {p / q: q for q in (5, 4, 3, 2, 1) for p in range(q, 8 * q + 1) if p / q >= 1.25}  # escala: menor denominador


def bordas(planos, n, w):
    """Marca com 1 cada pixel diferente do que está 'w' bytes antes. Devolve o mapa e quantos há em cada faixa de 'w' pixels."""
    d = 0
    for p in planos:
        p = int.from_bytes(p, "big")
        d |= p ^ (p >> 8 * w)
    d = bytes(w) + d.to_bytes(n * w, "big")[w:].translate(bytes([0] + [1] * 255))
    return int.from_bytes(d, "big"), [d.count(1, i, i + w) for i in range(0, n * w, w)]


def evidencia(pos, s, fase):
    """Quanto as posições das trocas de cor indicam pixels esticados 's' vezes a partir de 'fase'.

    Devolve (bits, cheia), e 0 bits se alguma não encaixa. Cheia: há troca em todas as posições que a ampliação permite.
    """
    k, primeira = -1, None
    for j in pos:  # a troca k tem de cair a até meio pixel de k * s; o empate vai para qualquer lado, conforme o programa
        k = max(k + 1, math.ceil((j - fase - 0.5 - 1e-6) / s))
        if k * s + fase - 0.5 - 1e-6 > j:
            return 0, False
        primeira = k if primeira is None else primeira
    t, n, c = pos[-1] - pos[0], k - primeira, len(pos) - 2  # a primeira e a última são o contorno: só o miolo prova
    if c < 1:
        return 0, False
    empates = sum(1 for i in range(primeira + 1, k) if abs((i * s + fase + 0.5) % 1 - 0.5) > 0.5 - 1e-5)
    combina = lambda a, b: (math.lgamma(a + 1) - math.lgamma(b + 1) - math.lgamma(a - b + 1)) / math.log(2)
    return combina(t - 1, c) - combina(n - 1, c) - empates * c / max(1, n - 1), c + 1 == n


def repete(mapa, m, w, faixas, cheia):
    """O desenho volta a cada p pixels? Tijolo, grade, cerca e janela caem em uma grade por natureza, e não provam ampliação.

    'm' é a contagem do mapa em cada faixa, e 'cheia' vem de evidencia().
    """
    pos = [i for i, v in enumerate(m) if v]
    trechos = [faixas[i] for i in pos[:-1]]
    if max(map(trechos.count, set(trechos))) > 0.4 * len(trechos):  # a mesma faixa entre as outras: o rejunte, a parede entre janelas
        return True
    m = m[pos[0]:pos[-1] + 1]
    for p in range(2, len(m) // 2 + 1):
        pares = [(a, b) for a, b in zip(m, m[p:]) if a or b]
        if len(pares) < 3:
            continue
        comuns = (mapa & mapa >> 8 * w * p).bit_count()
        if (comuns >= 0.7 * (sum(map(sum, pares)) - comuns)  # as mesmas bordas, mesmo com um tijolo faltando
                or sum(a == b for a, b in pares) >= 0.75 * len(pares)  # a mesma quantidade: degrau, fiada deslocada
                or not cheia and all(a and b for a, b in pares)):  # sempre as mesmas posições vazias
            return True
    return False


def escala(w, h, px):
    """Procura o tamanho original de um sprite ampliado por vizinho mais próximo, em qualquer escala a partir de 1,25.

    Devolve (escala, tamanho original, com margem?, bits, prova). 'bits' mede o encaixe das trocas de cor na grade da
    ampliação; 'prova' é a parte que vem de desenho irregular, porque desenho que se repete encaixa sem ter sido ampliado.
    """
    alfa = px[3::4]
    mascara = int.from_bytes(alfa.translate(bytes([0] + [255] * 255)), "big")  # a cor de pixel transparente não conta
    planos = [(int.from_bytes(px[k::4], "big") & mascara).to_bytes(w * h, "big") for k in range(3)] + [alfa]
    lados = []
    for n, t, ps in ((w, h, [b"".join(p[x::w] for x in range(w)) for p in planos]), (h, w, planos)):  # colunas e linhas
        mapa, m = bordas(ps, n, t)
        lados.append((mapa, m, t, [b"".join(p[i:i + t] for p in ps) for i in range(0, n * t, t)]))
    trocas = [[i for i, v in enumerate(m) if v] for _, m, _, _ in lados]
    melhor = (1, (w, h), False, 0, 0)
    if min(map(len, trocas)) < 3:
        return melhor
    inteiros = [(w / n, 0) for n in range(1, int(w / 1.25) + 1) if round(h * n / w) and abs(round(h * n / w) * w / n - h) < 1]
    for s, q in inteiros + sorted(FRACOES.items()):
        achou, custo = [], 1 if q else 0 if s in FRACOES else 2  # hipótese mais solta precisa de mais prova: 41 pixels viram 62 menos vezes que uma margem
        for pos in trocas:  # arquivo inteiro: a grade começa no canto (Godot, OpenCV) ou meio pixel depois (Pillow, GPU), com o empate para um lado, para o outro ou misturado
            fases = [pos[0] + i / (2 * q) for i in range(-q, q + 1)] if q else (0, 0.5, -1e-4, 1e-4, 0.4999, 0.5001)
            b, cheia = max(evidencia(pos, s, f) for f in fases)
            achou.append((b - custo * math.log2(len(fases)), cheia))
        bits = sum(b for b, _ in achou)
        if min(achou)[0] > 0 and bits > melhor[3]:
            tamanho = tuple(round((pos[-1] - pos[0]) / s) for pos in trocas) if q else (round(w / s), round(h / s))
            melhor = (s, tamanho, bool(q), bits, achou)
    if melhor[3] < AVISA:
        return 1, (w, h), False, melhor[3], 0
    return *melhor[:4], sum(b for (b, cheia), lado in zip(melhor[4], lados) if not repete(*lado, cheia))


def conferir(caminho, max_cores=32, grade=16):
    w, h, px = ler_png(caminho)
    pixels = [px[i:i + 4] for i in range(0, len(px), 4)]
    cores = {p for p in pixels if p[3]}
    semi = sum(1 for p in pixels if 0 < p[3] < 255)
    (k, (n, m), margem, bits, prova), erros, avisos = escala(w, h, px), [], []
    original = f"cerca de {n}x{m}, sem contar a margem," if margem else f"{n}x{m}"
    if prova >= ACUSA and abs(k - round(k)) < 0.02:
        erros.append(f"ampliada {k:.0f}x: salve em {original} e deixe a engine ampliar")
    elif prova >= ACUSA:
        erros.append(f"ampliada {k:.3g}x: a escala não é inteira, e os pixels saíram com tamanhos diferentes. O original tem {original.rstrip(',')}")
    elif bits >= AVISA:
        avisos.append(f"pode estar ampliada {k:.3g}x; confira. Desenho pequeno ou que se repete, como tijolo e grade, também dá este aviso")
        k = 1
    if margem or k == 1:
        n, m = w, h
    if len(cores) > max_cores:
        erros.append(f"{len(cores)} cores (máximo {max_cores}): sinal de borrão, redução suave ou imagem de IA sem limpeza")
    if semi > 0.02 * len(pixels):
        avisos.append(f"{semi} pixels semitransparentes: borda suavizada")
    if n % grade or m % grade:
        avisos.append(f"{n}x{m} não é múltiplo de {grade}")
    return dict(erros=erros, avisos=avisos, cores=len(cores), escala=k, tamanho=(w, h))


def indexado(caminho, w, h, bits, paleta, indices):
    """Grava PNG com paleta e menos de 8 bits por pixel, para o teste."""
    cru = b""
    for y in range(h):
        linha = indices[y * w:y * w + w]
        cru += b"\0" + bytes(sum(v << (8 - bits - i * bits) for i, v in enumerate(linha[x:x + 8 // bits])) for x in range(0, w, 8 // bits))
    bloco = lambda t, c: struct.pack(">I", len(c)) + t + c + struct.pack(">I", zlib.crc32(t + c))
    Path(caminho).write_bytes(b"\x89PNG\r\n\x1a\n" + bloco(b"IHDR", struct.pack(">IIBBBBB", w, h, bits, 3, 0, 0, 0)) + bloco(b"PLTE", b"".join(p[:3] for p in paleta)) + bloco(b"tRNS", bytes(p[3] for p in paleta)) + bloco(b"IDAT", zlib.compress(cru)) + bloco(b"IEND", b""))


def testar():
    with tempfile.TemporaryDirectory() as d:
        d = Path(d)
        pal = [b"\0\0\0\0", b"\x10\x10\x20\xff", b"\xe0\x40\x40\xff", b"\xf0\xd0\x60\xff"]
        r = random.Random(4)
        # Um boneco: silhueta cheia no meio, borda transparente e detalhe de 1 pixel.
        base = [[r.randrange(1, 4) if (x - 15.5) ** 2 / 90 + (y - 16) ** 2 / 200 < 1 else 0 for x in range(32)] for y in range(32)]

        def salvar(nome, larg, alt, cor):
            gravar_png(d / nome, larg, alt, b"".join(cor(x, y) for y in range(alt) for x in range(larg)))
            return conferir(d / nome)

        a = salvar("a.png", 32, 32, lambda x, y: pal[base[y][x]])
        assert not a["erros"] and not a["avisos"] and a["cores"] == 3 and a["escala"] == 1, a
        for k in (2, 4, 1.25, 1.5, 2.5, 3.5):
            t = int(32 * k)
            for nome, volta in (("centro", lambda v: int((v + 0.5) / k)), ("canto", lambda v: int(v / k))):
                e = salvar("b.png", t, t, lambda x, y: pal[base[volta(y)][volta(x)]])["erros"]
                assert e and f"ampliada {k:.3g}x" in e[0] and "32x32" in e[0], f"sprite ampliado passou sem erro: {k}x pelo {nome}, {e}"
        # O mesmo boneco solto em um quadro maior ou cortado rente, como sai da exportação com "trim".
        colunas, linhas = [[i for i in range(32) if any(f(i))] for f in (lambda i: [l[i] for l in base], lambda i: base[i])]
        medida = f"cerca de {len(colunas)}x{len(linhas)}"
        for k in (1.25, 1.5, 2, 2.5, 3.5):
            cor = lambda x, y: pal[base[int(y / k)][int(x / k)]] if 0 <= x < 32 * k and 0 <= y < 32 * k else pal[0]
            for dx, dy in ((5, 9), (7, 4)):
                e = salvar("m.png", int(32 * k) + 14, int(32 * k) + 17, lambda x, y: cor(x - dx, y - dy))["erros"]
                assert e and f"ampliada {k:.3g}x" in e[0] and (medida in e[0] or "sem contar" not in e[0]), f"sprite com margem ou recortado passou: {k}x em ({dx}, {dy}), {e}"
            xs, ys = [[i for i in range(int(32 * k)) if int(i / k) in dentro] for dentro in (colunas, linhas)]
            e = salvar("m.png", len(xs), len(ys), lambda x, y: cor(xs[0] + x, ys[0] + y))["erros"]
            assert e and f"ampliada {k:.3g}x" in e[0], f"sprite com margem ou recortado passou: {k}x cortado rente, {e}"
        grama, terra = b"\x3c\xa0\x3c\xff", b"\x78\x50\x28\xff"
        legitimos = {
            "metade grama, metade terra": (16, lambda x, y: grama if y < 8 else terra),
            "xadrez de 4 pixels": (32, lambda x, y: grama if (x // 4 + y // 4) % 2 else terra),
            "tijolo com junta de 1 pixel": (32, lambda x, y: grama if y % 8 == 7 or (x + y // 8 % 2 * 8) % 16 == 15 else terra),
            "faixas de céu": (64, lambda x, y: bytes([20 * (y // 8), 40, 200, 255])),
            "escada de 4 pixels": (32, lambda x, y: terra if x // 4 >= 7 - y // 4 else pal[0]),
        }
        for nome, (t, cor) in legitimos.items():
            e = salvar("l.png", t, t, cor)["erros"]
            assert not e, f"arte legítima acusada de ampliada: {nome}, {e}"
        # O que se repete cai em uma grade por natureza: no máximo um aviso.
        tom = [[bytes([r.randrange(90, 170, 20), 80, 40, 255]) for _ in range(64)] for _ in range(64)]
        tijolo = lambda x, y, larg, alt, junta: y % alt < junta or (x + y // alt % 2 * (larg // 2)) % larg < junta
        repetidos = {
            "tijolo 16x8": lambda x, y: grama if tijolo(x, y, 16, 8, 1) else terra,
            "azulejo 8x8": lambda x, y: grama if x % 8 == 7 or y % 8 == 7 else terra,
            "cerca": lambda x, y: terra if x % 4 == 0 or y in (9, 10, 30) else pal[0],
            "chapa ondulada": lambda x, y: grama if x % 3 == 0 or y % 24 == 0 else terra,
            "tijolo com um tom por peça": lambda x, y: grama if tijolo(x, y, 6, 3, 1) else tom[(x + y // 3 % 2 * 3) // 6][y // 3],
            "muro com tijolos faltando": lambda x, y: grama if tijolo(x, y, 6, 6, 2) else pal[0] if (x // 6 * 7 + y // 6 * 3) % 8 == 0 else tom[x // 6][y // 6],
            "janelas acesas e apagadas": lambda x, y: terra if x % 3 == 0 or y % 3 == 0 else pal[3] if tom[x // 3][y // 3][0] > 120 else pal[1],
        }
        for p in range(2, 13):
            for l in {1, p // 2, p - 1}:
                repetidos |= {
                    f"tijolo {2 * p}x{p} com junta de {l}": lambda x, y, p=p, l=l: grama if tijolo(x, y, 2 * p, p, l) else terra,
                    f"grade de {p} com linha de {l}": lambda x, y, p=p, l=l: grama if x % p < l or y % p < l else terra,
                    f"degraus de {p}x{l}": lambda x, y, p=p, l=l: grama if y >= x // p * l else terra,
                }
        for nome, cor in repetidos.items():
            for t in (48, 64):
                e = salvar("l.png", t, t, cor)["erros"]
                assert not e, f"desenho que se repete acusado de ampliada: {nome} em {t}x{t}, {e}"
        for bits in (1, 2, 4):
            indices = [min(v, (1 << bits) - 1) for l in base for v in l]
            indexado(d / "i.png", 32, 32, bits, pal[:1 << bits], indices)
            r = rodar([str(d / "i.png")], 32, 16)
            assert not r[str(d / "i.png")]["erros"], f"PNG de 1, 2 ou 4 bits recusado: {bits} bits, {r}"
            assert ler_png(d / "i.png") == (32, 32, b"".join(pal[v] for v in indices)), f"PNG de {bits} bits com pixels errados"
        (d / "lixo.png").write_bytes(b"\x89PNG\r\n\x1a\n")
        try:
            r = rodar([str(d / "nada.png"), str(d / "vazio*.png"), str(d / "lixo.png"), str(d / "a.*")], 32, 16)
        except Exception as e:
            raise AssertionError(f"arquivo ausente ou curinga derrubou a conferência: {e!r}") from e
        assert [bool(x["erros"]) for x in r.values()] == [True, True, True, False], r
        e = salvar("c.png", 16, 16, lambda x, y: bytes((x * 16, y * 16, x * y, 255)))["erros"]
        assert any("cores (máximo 32)" in m for m in e), f"cores demais sem erro: {e}"
        meio = salvar("e.png", 32, 32, lambda x, y: pal[base[y][x]][:3] + b"\x80" if base[y][x] and (x + y) % 3 == 0 else pal[base[y][x]])
        assert any("semitransparentes" in m for m in meio["avisos"]), f"borda suavizada sem aviso: {meio}"
        torto = salvar("g.png", 30, 32, lambda x, y: pal[base[y][x]])
        assert any("30x32 não é múltiplo de 16" in m for m in torto["avisos"]), f"tamanho fora da grade sem aviso: {torto}"
        bloco = lambda t, c: struct.pack(">I", len(c)) + t + c + struct.pack(">I", zlib.crc32(t + c))
        cru = b"".join(b"\0" + b"".join(bytes(v for c in pal[base[y][x]] for v in (c, 7)) for x in range(32)) for y in range(32))  # dois bytes por canal
        (d / "q.png").write_bytes(b"\x89PNG\r\n\x1a\n" + bloco(b"IHDR", struct.pack(">IIBBBBB", 32, 32, 16, 6, 0, 0, 0)) + bloco(b"IDAT", zlib.compress(cru)) + bloco(b"IEND", b""))
        assert ler_png(d / "q.png") == ler_png(d / "a.png"), "PNG de 16 bits com pixels errados"
        # Os programas escolhem um filtro por linha: aqui, a linha y usa o filtro y % 5. Com e sem alfa.
        for cor, canais in ((6, 4), (2, 3)):
            linhas = [random.Random(y).randbytes(32 * canais) for y in range(32)]
            cru = b""
            for y, l in enumerate(linhas):
                cru += bytes([y % 5])
                for x, v in enumerate(l):
                    a, b, q = l[x - canais] if x >= canais else 0, linhas[y - 1][x] if y else 0, linhas[y - 1][x - canais] if y and x >= canais else 0
                    paeth = min((a, b, q), key=lambda c: abs(a + b - q - c))
                    cru += bytes([(v - (0, a, b, (a + b) // 2, paeth)[y % 5]) & 255])
            (d / "f.png").write_bytes(b"\x89PNG\r\n\x1a\n" + bloco(b"IHDR", struct.pack(">IIBBBBB", 32, 32, 8, cor, 0, 0, 0)) + bloco(b"IDAT", zlib.compress(cru)) + bloco(b"IEND", b""))
            certo = b"".join(l[i:i + canais] + b"\xff" * (4 - canais) for l in linhas for i in range(0, 32 * canais, canais))
            assert ler_png(d / "f.png") == (32, 32, certo), f"PNG com filtro de linha e {canais} canais com pixels errados"
    print("ok")


def rodar(padroes, cores, grade):
    """Confere cada arquivo. Um problema em um deles vira ERRO daquele arquivo e não para os outros."""
    saida = {}
    for p in padroes:
        # O terminal do Windows entrega o curinga sem expandir.
        nomes = sorted(glob.glob(p)) if any(c in p for c in "*?[") and not Path(p).exists() else [p]
        for f in nomes or [p]:
            try:
                saida[f] = conferir(f, cores, grade)
            except FileNotFoundError:
                saida[f] = dict(erros=["nenhum arquivo com esse nome"])
            except (OSError, ValueError, UnboundLocalError, struct.error, zlib.error, LookupError) as e:
                saida[f] = dict(erros=[str(e) if type(e) is ValueError else "PNG incompleto ou corrompido"])
    return saida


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
    r = rodar(a.arquivos, a.cores, a.grade)
    for f, x in r.items():
        print(f"{f}: {x['tamanho'][0]}x{x['tamanho'][1]}, {x['cores']} cores" if "tamanho" in x else f"{f}:")
        for e in x["erros"]:
            print(f"  ERRO  {e}")
        for e in x.get("avisos", ()):
            print(f"  AVISO {e}")
    return 1 if any(x["erros"] for x in r.values()) else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
