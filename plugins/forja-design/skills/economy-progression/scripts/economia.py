#!/usr/bin/env python3
"""Simula ganhos e compras ao longo do jogo e mostra quanto se espera entre recompensas.

Uso:
  python3 economia.py economia.json [--minutos 180]
  python3 economia.py --exemplo > economia.json
  python3 economia.py --teste

economia.json: { "ganho_por_min": 40, "itens": [ {"nome":"espada","custo":100,"cresce":1.35,"ganho":1.12,"max":10} ] }
  cresce: o custo é multiplicado a cada nível. ganho: a renda é multiplicada a cada compra (1 = item sem efeito na renda).
"""
import argparse
import json
import sys
from pathlib import Path

EXEMPLO = {"ganho_por_min": 40, "itens": [
    {"nome": "arma", "custo": 60, "cresce": 1.45, "ganho": 1.18, "max": 12},
    {"nome": "armadura", "custo": 90, "cresce": 1.5, "ganho": 1.0, "max": 10},
    {"nome": "bolsa", "custo": 150, "cresce": 1.8, "ganho": 1.3, "max": 6}]}


def simular(e, minutos=180):
    """Compra sempre o item mais barato que couber, como faz a maioria dos jogadores. Passos de 0,1 min."""
    renda, saldo, nivel, compras = float(e["ganho_por_min"]), 0.0, [0] * len(e["itens"]), []
    for passo in range(int(minutos * 10)):
        saldo += renda / 10
        while True:
            op = [(i["custo"] * i["cresce"] ** nivel[k], k) for k, i in enumerate(e["itens"]) if nivel[k] < i.get("max", 10 ** 9)]
            if not op or min(op)[0] > saldo:
                break
            custo, k = min(op)
            saldo -= custo
            nivel[k] += 1
            renda *= e["itens"][k]["ganho"]
            compras.append(dict(min=passo / 10, item=e["itens"][k]["nome"], nivel=nivel[k], custo=custo, renda=renda))
    return compras, saldo, renda


def avisos(e, compras, saldo, renda, minutos):
    a = []
    if not compras:
        return ["nada é comprado: tudo custa caro demais"]
    if compras[0]["min"] > 5:
        a.append(f"a primeira compra só vem aos {compras[0]['min']:.0f} min")
    esperas = [(b["min"] - x["min"], x["min"]) for x, b in zip(compras, compras[1:])]
    if esperas and max(esperas)[0] > max(15, minutos * 0.12):
        a.append(f"espera de {max(esperas)[0]:.0f} min sem comprar nada, a partir de {max(esperas)[1]:.0f} min")
    if len(compras) > minutos * 1.5:
        a.append(f"{len(compras)} compras em {minutos} min: cada uma vale pouco")
    if saldo > renda * 20:
        a.append(f"sobra dinheiro sem uso no fim ({saldo:.0f}): faltam destinos")
    if sum(i.get("max", 10 ** 9) for i in e["itens"]) == len(compras) and compras[-1]["min"] < minutos * 0.7:
        a.append(f"tudo comprado aos {compras[-1]['min']:.0f} min")
    return a


def testar():
    c, s, r = simular(EXEMPLO, 60)
    assert c and all(x["min"] <= y["min"] for x, y in zip(c, c[1:]))
    gasto = sum(x["custo"] for x in c)
    assert gasto > 0 and s >= 0 and r > EXEMPLO["ganho_por_min"]
    caro = {"ganho_por_min": 1, "itens": [{"nome": "x", "custo": 1e9, "cresce": 2, "ganho": 1}]}
    assert "caro demais" in avisos(caro, *simular(caro, 30), 30)[0]
    solto = {"ganho_por_min": 1000, "itens": [{"nome": "x", "custo": 10, "cresce": 1.0, "ganho": 1, "max": 3}]}
    m = " ".join(avisos(solto, *simular(solto, 60), 60))
    assert "sem uso" in m and "tudo comprado" in m, m
    muro = {"ganho_por_min": 10, "itens": [{"nome": "x", "custo": 10, "cresce": 4, "ganho": 1.0}]}
    assert any("espera" in x for x in avisos(muro, *simular(muro, 180), 180))
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivo", nargs="?")
    p.add_argument("--minutos", type=int, default=180)
    p.add_argument("--exemplo", action="store_true")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    if a.exemplo:
        return print(json.dumps(EXEMPLO, indent=1, ensure_ascii=False))
    if not a.arquivo:
        p.error("informe economia.json (veja --exemplo)")
    e = json.loads(Path(a.arquivo).read_text(encoding="utf-8"))
    c, s, r = simular(e, a.minutos)
    for x in c:
        print(f"{x['min']:7.1f} min  {x['item']:12} nível {x['nivel']:<3} custo {x['custo']:9.0f}  renda {x['renda']:8.0f}/min")
    for x in avisos(e, c, s, r, a.minutos):
        print("!", x)


if __name__ == "__main__":
    sys.exit(main())
