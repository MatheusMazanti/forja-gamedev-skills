#!/usr/bin/env python3
"""Gera uma LUT 3D (.cube) para color grading.

Uso:
  python3 gerar_lut.py --preset entardecer -o entardecer.cube
  python3 gerar_lut.py --sombra 0.8,0.98,1.22 --luz 1.14,1,0.8 --pivo 0.64 --contraste 0.35 --saturacao 1.12 --preto 0.02 -o minha.cube
  python3 gerar_lut.py --teste

A entrada e a saída da LUT são sRGB de 0 a 1: aplique DEPOIS do tone mapping.
"""
import argparse
import contextlib
import io
import sys
import tempfile
from pathlib import Path

PRESETS = {
    "neutra": dict(sombra=(1, 1, 1), luz=(1, 1, 1), contraste=0.0, saturacao=1.0, preto=0.0, pivo=0.64),
    "entardecer": dict(sombra=(0.80, 0.98, 1.22), luz=(1.14, 1.0, 0.80), contraste=0.35, saturacao=1.12, preto=0.02, pivo=0.64),
    "cyberpunk": dict(sombra=(0.75, 0.95, 1.30), luz=(1.12, 0.95, 1.08), contraste=0.45, saturacao=1.20, preto=0.01, pivo=0.64),
    "neve": dict(sombra=(0.88, 0.98, 1.14), luz=(1.03, 1.0, 0.97), contraste=0.20, saturacao=0.95, preto=0.03, pivo=0.64),
    "terror": dict(sombra=(0.85, 1.02, 1.00), luz=(0.98, 1.03, 0.92), contraste=0.50, saturacao=0.65, preto=0.0, pivo=0.64),
}


def misturar(a, b, t):
    return a + (b - a) * t


def limitar(x):
    return min(1.0, max(0.0, x))


def aplicar(rgb, sombra, luz, contraste, saturacao, preto, pivo):
    c = [misturar(x, x * x * (3 - 2 * x), contraste) for x in rgb]  # curva em S
    y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    claro = limitar(0.5 + (y - pivo) / 0.6)  # 0 = tom de sombra, 1 = tom de luz, com passagem gradual em torno do pivô
    c = [x * misturar(sombra[i], luz[i], claro) for i, x in enumerate(c)]
    c = [misturar(y, x, saturacao) for x in c]
    return [limitar(preto + x * (1 - preto)) for x in c]


def gerar(destino, tamanho, titulo, **grade):
    linhas = [f'TITLE "{titulo}"', f"LUT_3D_SIZE {tamanho}", "DOMAIN_MIN 0.0 0.0 0.0", "DOMAIN_MAX 1.0 1.0 1.0"]
    n = tamanho - 1
    for b in range(tamanho):  # no formato .cube o vermelho varia mais rápido
        for g in range(tamanho):
            for r in range(tamanho):
                linhas.append("%.6f %.6f %.6f" % tuple(aplicar((r / n, g / n, b / n), **grade)))
    Path(destino).write_text("\n".join(linhas) + "\n", encoding="utf-8")


def ler(arq):
    return [tuple(map(float, x.split())) for x in Path(arq).read_text(encoding="utf-8").splitlines()[4:]]


def testar():
    with tempfile.TemporaryDirectory() as d, contextlib.redirect_stdout(io.StringIO()):
        arq = Path(d) / "n.cube"
        gerar(arq, 5, "neutra", **PRESETS["neutra"])
        dados = ler(arq)
        assert len(dados) == 125, "tamanho errado"
        assert dados[1] == (0.25, 0.0, 0.0), "a ordem dos eixos está errada"
        assert all(abs(dados[i][0] - (i % 5) / 4) < 1e-6 for i in range(125)), "a neutra deveria ser identidade"
        # O que a pessoa roda é o comando, e não a função: cada opção precisa chegar ao arquivo.
        pedido = dict(sombra=(0.8, 0.98, 1.22), luz=(1.14, 1.0, 0.8), contraste=0.35, saturacao=1.12, preto=0.02, pivo=0.4)
        opcoes = [x for k, v in pedido.items() for x in (f"--{k}", ",".join(map(str, v)) if isinstance(v, tuple) else str(v))]
        for comando, grade in ((opcoes, pedido), (["--preset", "terror", "--pivo", "0.4"], {**PRESETS["terror"], "pivo": 0.4})):
            main([*comando, "--tamanho", "3", "-o", str(arq)])
            certo = [aplicar((r / 2, g / 2, b / 2), **grade) for b in range(3) for g in range(3) for r in range(3)]
            assert all(abs(x - y) < 1e-5 for l, c in zip(ler(arq), certo, strict=True) for x, y in zip(l, c)), f"o comando ignorou uma opção: {comando}"
    for nome, p in PRESETS.items():
        cinzas = [sum(aplicar((i / 20,) * 3, **p)) for i in range(21)]
        assert all(b >= a - 1e-9 for a, b in zip(cinzas, cinzas[1:])), f"{nome}: o degradê de cinza inverte"
    e = PRESETS["entardecer"]
    s, l = aplicar((0.15,) * 3, **e), aplicar((0.85,) * 3, **e)
    assert s[2] > s[0] and l[0] > l[2], "entardecer deveria ter sombra fria e luz quente"
    for y in (0.4, 0.5, 0.6):  # a sombra que um objeto projeta no chão claro costuma cair nesta faixa
        r, _, b = aplicar((y,) * 3, **e)
        assert b > r, f"a sombra projetada esquenta no entardecer (cinza {y}: R {r:.2f}, B {b:.2f})"
    baixo, alto = (aplicar((0.5,) * 3, **{**e, "pivo": p}) for p in (0.3, 0.8))
    assert baixo[0] > baixo[2] and alto[2] > alto[0], "o pivô não decide de que lado fica o cinza médio"
    print("ok")


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    trio = lambda s: tuple(float(x) for x in s.split(","))
    p.add_argument("--preset", choices=sorted(PRESETS), default="neutra")
    p.add_argument("--sombra", type=trio, help="multiplicador R,G,B nas áreas escuras")
    p.add_argument("--luz", type=trio, help="multiplicador R,G,B nas áreas claras")
    p.add_argument("--pivo", type=float, help="luminância na tela que separa sombra de luz, de 0 a 1 (padrão 0.64)")
    p.add_argument("--contraste", type=float)
    p.add_argument("--saturacao", type=float)
    p.add_argument("--preto", type=float, help="quanto erguer o preto (0 a 0.05)")
    p.add_argument("--tamanho", type=int, default=33)
    p.add_argument("-o", "--saida")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args(argv)
    if a.teste:
        return testar()
    if not a.saida:
        p.error("informe -o arquivo.cube")
    grade = dict(PRESETS[a.preset])
    grade.update({k: v for k in grade if (v := getattr(a, k)) is not None})
    gerar(a.saida, a.tamanho, Path(a.saida).stem, **grade)
    print(f"{a.saida}: {a.tamanho}^3")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
