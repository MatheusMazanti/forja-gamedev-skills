#!/usr/bin/env python3
"""Tabela de golpes: quantos acertos e segundos para matar, e quais golpes não têm resposta possível.

Uso:
  python3 combate.py golpes.csv --vida 100 --armadura 20
  python3 combate.py --teste

CSV com cabeçalho: nome,dano,preparo,ativo,recuperacao,atordoa   (tempos em quadros de 60 FPS)
"""
import argparse
import csv
import io
import math
import sys

REACAO = 15  # 250 ms: tempo de reação visual comum, em quadros


def dano_final(dano, armadura):
    """Redução que nunca chega a 100% e em que cada ponto de armadura vale o mesmo em vida efetiva."""
    return dano * 100 / (100 + armadura)


def analisar(golpes, vida, armadura):
    saida = []
    for g in golpes:
        d = dano_final(g["dano"], armadura)
        total = g["preparo"] + g["ativo"] + g["recuperacao"]
        acertos = math.ceil(vida / d - 1e-9)
        tempo = (g["preparo"] + (acertos - 1) * total) / 60
        # Quadros de vantagem quando acerta no primeiro quadro ativo.
        vantagem = g["atordoa"] - (g["ativo"] - 1) - g["recuperacao"]
        avisos = []
        if g["preparo"] < REACAO and acertos <= 2:
            avisos.append("mata em até 2 golpes sem dar tempo de reagir")
        if vantagem > g["preparo"]:
            avisos.append("prende o alvo para sempre: atordoa mais do que dura")
        saida.append(dict(nome=g["nome"], dano=d, acertos=acertos, tempo=tempo, dps=d * 60 / total, vantagem=vantagem, avisos=avisos))
    melhor = max(s["dps"] for s in saida)
    if len(saida) > 2:
        for s, g in zip(saida, golpes):
            if s["dps"] == melhor and g["preparo"] == min(x["preparo"] for x in golpes):
                s["avisos"].append("é o mais rápido e o mais forte: os outros perdem o sentido")
    return saida


def ler(texto):
    return [{k: (v if k == "nome" else float(v)) for k, v in linha.items()} for linha in csv.DictReader(io.StringIO(texto))]


def testar():
    base = "nome,dano,preparo,ativo,recuperacao,atordoa\n"
    r = analisar(ler(base + "leve,10,6,3,12,14\npesado,30,20,4,26,30\nmedio,18,12,3,18,20\n"), 100, 0)
    assert [x["acertos"] for x in r] == [10, 4, 6]
    assert abs(r[0]["tempo"] - (6 + 9 * 21) / 60) < 1e-9
    assert not r[1]["avisos"], r[1]
    assert dano_final(100, 100) == 50 and dano_final(50, 0) == 50
    assert "sem dar tempo" in analisar(ler(base + "x,60,5,3,10,5\n"), 100, 0)[0]["avisos"][0]
    assert "para sempre" in analisar(ler(base + "x,5,4,2,6,20\n"), 100, 0)[0]["avisos"][0]
    assert any("perdem o sentido" in a for x in analisar(ler(base + "a,20,4,2,8,5\nb,10,9,2,20,5\nc,15,12,2,20,5\n"), 100, 0) for a in x["avisos"])
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("csv", nargs="?")
    p.add_argument("--vida", type=float, default=100)
    p.add_argument("--armadura", type=float, default=0)
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    if not a.csv:
        p.error("informe o CSV de golpes")
    print(f"{'golpe':14}{'dano':>7}{'acertos':>9}{'mata em':>10}{'DPS':>7}{'vantagem':>10}")
    for s in analisar(ler(open(a.csv, encoding='utf-8').read()), a.vida, a.armadura):
        print(f"{s['nome']:14}{s['dano']:7.1f}{s['acertos']:9d}{s['tempo']:9.2f}s{s['dps']:7.0f}{s['vantagem']:+10.0f}")
        for av in s["avisos"]:
            print(f"  ! {av}")


if __name__ == "__main__":
    sys.exit(main())
