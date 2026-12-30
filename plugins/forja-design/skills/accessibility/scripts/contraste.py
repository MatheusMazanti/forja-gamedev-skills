#!/usr/bin/env python3
"""Mede contraste de texto e confere se as cores do jogo continuam distintas para quem tem daltonismo.

Uso:
  python3 contraste.py --texto "#ffffff" --fundo "#3a6ea5"            exige 4,5:1; com --grande (texto grande ou ícone), 3:1
  python3 contraste.py --paleta inimigo=#d03030 aliado=#30a040 item=#e0b020 fundo=#404850
  python3 contraste.py --teste
Sai com 1 se alguma cor reprovar.
"""
import argparse
import contextlib
import io
import itertools
import re
import shlex
import sys
from pathlib import Path

# Matrizes de Viénot, Brettel e Mollon (1999), em RGB linear.
TIPOS = {
    "protanopia (vermelho)": ((0.11238, 0.88762, 0.0), (0.11238, 0.88762, 0.0), (0.00401, -0.00401, 1.0)),
    "deuteranopia (verde)": ((0.29275, 0.70725, 0.0), (0.29275, 0.70725, 0.0), (-0.02234, 0.02234, 1.0)),
}


def ler(cor):
    c = cor.lstrip("#")
    if len(c) == 3:
        c = "".join(x * 2 for x in c)
    return [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def linear(c):
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def luminancia(c):
    r, g, b = linear(c)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contraste(a, b):
    x, y = sorted((luminancia(a), luminancia(b)), reverse=True)
    return (x + 0.05) / (y + 0.05)


def lab(lin):
    x = (0.4124 * lin[0] + 0.3576 * lin[1] + 0.1805 * lin[2]) / 0.95047
    y = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
    z = (0.0193 * lin[0] + 0.1192 * lin[1] + 0.9505 * lin[2]) / 1.08883
    f = [v ** (1 / 3) if v > 0.008856 else 7.787 * v + 16 / 116 for v in (x, y, z)]
    return 116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])


def simular(c, m):
    v = linear(c)
    return [min(1.0, max(0.0, sum(k * x for k, x in zip(linha, v)))) for linha in m]


def distancia(a, b, m=None):
    p, q = (lab(simular(x, m) if m else linear(x)) for x in (a, b))
    return sum((i - j) ** 2 for i, j in zip(p, q)) ** 0.5


def conferir(cores, minimo=20):
    ruins = []
    for (n1, c1), (n2, c2) in itertools.combinations(cores.items(), 2):
        for nome, m in [("visão comum", None), *TIPOS.items()]:
            d = distancia(c1, c2, m)
            if d < minimo:
                ruins.append((n1, n2, nome, d))
    return ruins


def testar():
    assert abs(contraste(ler("#000"), ler("#fff")) - 21) < 0.01
    assert abs(contraste(ler("#767676"), ler("#ffffff")) - 4.54) < 0.02, "valor conhecido da WCAG"
    # Valores tabelados de sRGB para Lab com branco D65: a distância mínima da paleta depende deles.
    for cor, certo in (("#ff0000", (53.24, 80.09, 67.20)), ("#0000ff", (32.30, 79.19, -107.86)), ("#040404", (1.10, 0, 0))):
        assert max(abs(x - y) for x, y in zip(lab(linear(ler(cor))), certo)) < 0.05, f"a conversão de {cor} para Lab está errada: {lab(linear(ler(cor)))}"
    for m in TIPOS.values():  # cinza não pode mudar de cor na simulação
        assert max(abs(x - y) for x, y in zip(simular(ler("#808080"), m), linear(ler("#808080")))) < 0.01
    verde_vermelho = conferir({"a": ler("#b04a30"), "b": ler("#6f7a2c")})
    assert any("verde" in r[2] or "vermelho" in r[2] for r in verde_vermelho), "não viu a confusão entre vermelho e verde"
    assert not any(r[2] == "visão comum" for r in verde_vermelho)
    assert not conferir({"a": ler("#ff8c1a"), "b": ler("#1a4dff")}), "laranja e azul são seguros"
    # O código de saída é o que um portão de CI lê. #888 sobre branco dá 3,54: ruim para texto, bom para ícone.
    with contextlib.redirect_stdout(io.StringIO()):
        assert main(["--texto", "#888888", "--fundo", "#ffffff"]) == 1, "texto ilegível saiu com código 0"
        assert main(["--texto", "#888888", "--fundo", "#ffffff", "--grande"]) == 0, "3,54 basta para texto grande e ícone"
        assert main(["--texto", "#aaaaaa", "--fundo", "#ffffff", "--grande"]) == 1, "2,32 não serve nem para ícone"
        # Os dois lados de cada mínimo: 4,54 e 4,48 em volta de 4,5; 3,03 e 2,99 em volta de 3.
        for cinza, grande, codigo in (("#767676", [], 0), ("#777777", [], 1), ("#949494", ["--grande"], 0), ("#959595", ["--grande"], 1)):
            assert main(["--texto", cinza, "--fundo", "#ffffff", *grande]) == codigo, f"o mínimo de contraste mudou: {cinza} em branco {' '.join(grande)} deveria sair com {codigo}"
        assert main(["--texto", "#888888", "--fundo", "#ffffff", "--paleta", "a=#ff8c1a", "b=#1a4dff"]) == 1, "paleta boa escondeu o texto ilegível"
        assert main(["--paleta", "laranja=#ff8c1a", "azul=#1a4dff"]) == 0, "laranja e azul foram reprovados"
    skill = Path(__file__).resolve().parent.parent / "SKILL.md"
    if skill.exists():
        texto = skill.read_text(encoding="utf-8")
        saidas = []
        for comando in re.findall(r"^python3 scripts/contraste\.py (.+?)(?:\s{2,}#.*)?$", texto, re.M):
            with contextlib.redirect_stdout(io.StringIO()) as s:
                saidas.append((main(shlex.split(comando)), s.getvalue()))
        assert [c for c, _ in saidas] == [0, 0, 1], f"os exemplos do SKILL.md não saem como o texto diz: códigos {[c for c, _ in saidas]}"
        d = re.search(r"inimigo e aliado se confundem em deuteranopia .*distância (\d+)", saidas[2][1])
        assert d and f"na deuteranopia, com distância {d[1]}, abaixo do mínimo de 20" in texto, f"a paleta de exemplo não reprova como o texto diz: {saidas[2][1]}"
    print("ok")


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--texto")
    p.add_argument("--fundo")
    p.add_argument("--grande", action="store_true", help="texto grande ou ícone: aceita 3:1")
    p.add_argument("--paleta", nargs="+", metavar="nome=#cor")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args(argv)
    if a.teste:
        return testar()
    falhou = False
    if a.texto and a.fundo:
        c, minimo = contraste(ler(a.texto), ler(a.fundo)), 3.0 if a.grande else 4.5
        falhou = c < minimo
        print(f"{'FALHA' if falhou else 'ok'}: contraste {c:.2f}:1, mínimo {minimo:g}:1 para {'texto grande e ícone' if a.grande else 'texto comum'}")
        if falhou and c >= 3 and not a.grande:
            print("serve só para texto grande e ícone (--grande)")
    if a.paleta:
        ruins = conferir({k: ler(v) for k, v in (x.split("=") for x in a.paleta)})
        for n1, n2, tipo, d in ruins:
            print(f"FALHA {n1} e {n2} se confundem em {tipo} (distância {d:.0f}; mínimo 20)")
        print("ok: todas distintas" if not ruins else "some forma, ícone ou brilho para separar")
        falhou |= bool(ruins)
    if not (a.texto and a.fundo) and not a.paleta:
        p.error("informe --texto e --fundo, ou --paleta")
    return 1 if falhou else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
