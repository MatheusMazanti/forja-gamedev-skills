#!/usr/bin/env python3
"""Lê eventos do jogo e mostra onde as pessoas param e onde morrem.

Uso:
  python3 funil.py eventos.jsonl --etapas inicio,fase_1,fase_2,chefe,fim
  python3 funil.py --teste

eventos.jsonl, uma linha por evento: {"sessao":"ab12","t":13.2,"evento":"etapa","nome":"fase_1"}
                                     {"sessao":"ab12","t":40.0,"evento":"morte","nome":"espinho","x":120,"y":40}
"""
import argparse
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path


def analisar(linhas, etapas):
    sess = defaultdict(list)
    ruins = 0
    for l in linhas:
        try:
            e = json.loads(l)
            sess[e["sessao"]].append((float(e["t"]), e["evento"], e.get("nome", "")))
        except (json.JSONDecodeError, KeyError, TypeError, ValueError):
            ruins += bool(l.strip())
    chegou, tempo, mortes, parou = Counter(), defaultdict(list), Counter(), Counter()
    for ev in sess.values():
        ev.sort()
        t_etapa = {n: t for t, k, n in reversed(ev) if k == "etapa"}  # a primeira vez em cada etapa
        feitas = [e for e in etapas if e in t_etapa]
        for e in feitas:
            chegou[e] += 1
        for a, b in zip(etapas, etapas[1:]):
            if a in t_etapa and b in t_etapa:
                tempo[a].append(t_etapa[b] - t_etapa[a])
        if feitas and feitas[-1] != etapas[-1]:
            parou[feitas[-1]] += 1
        mortes.update(n for _, k, n in ev if k == "morte")
    med = {e: sorted(v)[len(v) // 2] for e, v in tempo.items()}
    return dict(sessoes=len(sess), chegou=chegou, tempo=med, mortes=mortes, parou=parou, ruins=ruins)


def pior_etapa(r, etapas):
    perdas = [(1 - r["chegou"][b] / r["chegou"][a], a, b) for a, b in zip(etapas, etapas[1:]) if r["chegou"][a]]
    return max(perdas) if perdas else None


def testar():
    ls = []
    for i in range(100):
        ls.append(json.dumps(dict(sessao=str(i), t=0, evento="etapa", nome="inicio")))
        if i < 90:
            ls.append(json.dumps(dict(sessao=str(i), t=60, evento="etapa", nome="f1")))
        if i < 40:
            ls += [json.dumps(dict(sessao=str(i), t=100, evento="morte", nome="serra")), json.dumps(dict(sessao=str(i), t=200, evento="etapa", nome="fim"))]
    ls += ["lixo", ""]
    r = analisar(ls, ["inicio", "f1", "fim"])
    assert r["sessoes"] == 100 and r["chegou"]["f1"] == 90 and r["tempo"]["f1"] == 140 and r["ruins"] == 1, r
    assert pior_etapa(r, ["inicio", "f1", "fim"])[1:] == ("f1", "fim") and r["parou"]["f1"] == 50 and r["mortes"]["serra"] == 40
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivo", nargs="?")
    p.add_argument("--etapas", default="")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    et = [e for e in a.etapas.split(",") if e]
    if not a.arquivo or len(et) < 2:
        p.error("informe o arquivo e --etapas com pelo menos duas etapas")
    r = analisar(Path(a.arquivo).read_text(encoding="utf-8").splitlines(), et)
    base = r["chegou"][et[0]] or 1
    print(f"{r['sessoes']} sessões" + (f", {r['ruins']} linhas ignoradas" if r["ruins"] else ""))
    for e in et:
        n = r["chegou"][e]
        print(f"{e:16}{n:6d} {n / base:6.0%} {'#' * round(30 * n / base):30}" + (f" {r['tempo'][e]:.0f} s até a próxima" if e in r["tempo"] else ""))
    if (x := pior_etapa(r, et)):
        print(f"! maior perda: {x[1]} -> {x[2]}, {x[0]:.0%} desistem")
    if r["mortes"]:
        print("mortes:", ", ".join(f"{k} {v}" for k, v in r["mortes"].most_common(5)))
    if r["sessoes"] < 30:
        print("! menos de 30 sessões: trate como pista, não como prova")


if __name__ == "__main__":
    sys.exit(main())
