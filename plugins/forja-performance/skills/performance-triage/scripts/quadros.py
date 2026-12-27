#!/usr/bin/env python3
"""Lê tempos de quadro e diz se o problema é lentidão constante, engasgo ou queda gradual.

Uso:
  python3 quadros.py tempos.csv --alvo 60     (um tempo em ms por linha, ou a primeira coluna numérica do CSV)
  python3 quadros.py --teste
"""
import argparse
import re
import sys
from pathlib import Path


def ler(caminho):
    valores = []
    for linha in Path(caminho).read_text(encoding="utf-8").splitlines():
        for campo in re.split(r"[,;\t]", linha):
            try:
                valores.append(float(campo))
                break
            except ValueError:
                continue
    return valores


def percentil(ordenado, p):
    return ordenado[min(len(ordenado) - 1, int(p / 100 * len(ordenado)))]


def analisar(ms, alvo=60):
    orc = 1000 / alvo
    o = sorted(ms)
    p50, p95, p99 = (percentil(o, p) for p in (50, 95, 99))
    engasgos = [i for i, x in enumerate(ms) if x > max(2 * p50, orc * 1.5)]
    quarto = max(1, len(ms) // 4)
    inicio, fim = sorted(ms[:quarto])[quarto // 2], sorted(ms[-quarto:])[quarto // 2]
    r = dict(quadros=len(ms), orcamento=orc, p50=p50, p95=p95, p99=p99, engasgos=len(engasgos), deriva=fim / inicio)
    r["diagnostico"] = []
    if fim > inicio * 1.25:
        r["diagnostico"].append("piora com o tempo: vazamento, objetos que não somem ou aquecimento do aparelho")
    if p50 > orc:
        r["diagnostico"].append(f"lento o tempo todo: falta cortar {p50 - orc:.1f} ms por quadro (separe CPU e GPU)")
    if engasgos:
        dist = [b - a for a, b in zip(engasgos, engasgos[1:])]
        ritmo = len(dist) >= 3 and max(dist) - min(dist) <= 0.2 * (sum(dist) / len(dist))
        r["diagnostico"].append("engasgos em intervalo regular: coleta de lixo ou tarefa periódica" if ritmo else "engasgos irregulares: carregamento, compilação de shader ou criação de objetos")
    if not r["diagnostico"]:
        r["diagnostico"].append("dentro do orçamento")
    return r


def testar():
    import random
    r = random.Random(1)
    base = [r.uniform(12, 14) for _ in range(1200)]
    assert analisar(base)["diagnostico"] == ["dentro do orçamento"]
    gc = [x + (30 if i % 120 == 60 else 0) for i, x in enumerate(base)]
    assert "regular" in analisar(gc)["diagnostico"][0] and "irregular" not in analisar(gc)["diagnostico"][0]
    carga = [x + (40 if i in (50, 77, 600, 1100) else 0) for i, x in enumerate(base)]
    assert "irregulares" in analisar(carga)["diagnostico"][0]
    assert "lento" in analisar([x * 2 for x in base])["diagnostico"][0]
    assert "piora" in analisar([x * (1 + i / 1200) for i, x in enumerate(base)])["diagnostico"][0]
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivo", nargs="?")
    p.add_argument("--alvo", type=float, default=60, help="FPS desejado")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    if not a.arquivo:
        p.error("informe o arquivo de tempos")
    ms = ler(a.arquivo)
    if len(ms) < 100:
        sys.exit(f"só {len(ms)} quadros; grave pelo menos 100 (o ideal são 30 s de jogo)")
    r = analisar(ms, a.alvo)
    print(f"{r['quadros']} quadros, orçamento de {r['orcamento']:.1f} ms")
    print(f"p50 {r['p50']:.1f} ms | p95 {r['p95']:.1f} ms | p99 {r['p99']:.1f} ms | engasgos {r['engasgos']} | fim/início {r['deriva']:.2f}x")
    for d in r["diagnostico"]:
        print(f"- {d}")


if __name__ == "__main__":
    sys.exit(main())
