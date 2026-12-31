#!/usr/bin/env python3
"""Simula ganhos e compras ao longo do jogo e mostra quanto se espera entre recompensas.

Uso:
  python3 economia.py economia.json [--minutos 180]
  python3 economia.py --exemplo > economia.json
  python3 economia.py --teste

economia.json: { "ganho_por_min": 40, "itens": [ {"nome":"espada","custo":100,"cresce":1.35,"ganho":1.12,"max":10} ] }
  cresce: o custo é multiplicado a cada nível. ganho: a renda é multiplicada a cada compra (1 = item sem efeito na renda).
  max: quantas vezes dá para comprar. Sem max, não há limite.
Sai com 1 se a economia tem ganho infinito, mesmo com max, quando ele é alto demais para segurar a conta.
"""
import argparse
import contextlib
import io
import json
import math
import re
import sys
import tempfile
from pathlib import Path

EXEMPLO = {"ganho_por_min": 40, "itens": [
    {"nome": "arma", "custo": 60, "cresce": 1.45, "ganho": 1.18, "max": 12},
    {"nome": "armadura", "custo": 90, "cresce": 1.5, "ganho": 1.0, "max": 10},
    {"nome": "bolsa", "custo": 150, "cresce": 1.8, "ganho": 1.3, "max": 6}]}


def forca(itens):
    """Soma de log(ganho) / log(cresce). Quem compra o mais barato mantém os preços parecidos, então a renda cresce como o
    custo elevado a essa soma. Abaixo de 1, a espera (custo / renda) aumenta; acima de 1, encolhe até zero."""
    return sum(math.log(i["ganho"]) / math.log(i["cresce"]) for i in itens if i["cresce"] > 1)


def dispara(itens):
    """Sem 'max' para segurar, estes itens dão ganho infinito: preço que cai, preço parado que rende, ou renda que cresce mais que o custo."""
    return any(i["cresce"] < 1 or (i["cresce"] == 1 and i["ganho"] > 1) for i in itens) or forca(itens) > 1


def disparou(e, compras, renda):
    """A conta estourou na simulação: 50 compras que rendem em 6 segundos. Acontece também com 'max', se ele for alto demais para segurar."""
    return renda > 1e100 or (bool(compras) and compras[-1]["rendem"] >= 50 and dispara(e["itens"]))


def infinito(e, compras, renda):
    return disparou(e, compras, renda) or dispara([i for i in e["itens"] if "max" not in i])


def simular(e, minutos=180):
    """Compra sempre o item mais barato que couber, como faz a maioria dos jogadores. Passos de 0,1 min,
    com até 100 compras em cada um: ninguém aperta o botão mais que isso em 6 segundos. Para quando a conta dispara."""
    if any(i["custo"] <= 0 or i["cresce"] <= 0 or i["ganho"] <= 0 for i in e["itens"]):
        raise SystemExit("custo, cresce e ganho precisam ser maiores que zero")
    renda, saldo, nivel, compras = float(e["ganho_por_min"]), 0.0, [0] * len(e["itens"]), []
    for passo in range(int(minutos * 10)):
        saldo, antes, rendem = saldo + renda / 10, len(compras), 0
        while len(compras) - antes < 100 and not disparou(e, compras, renda):
            op = [(i["custo"] * i["cresce"] ** nivel[k], k) for k, i in enumerate(e["itens"]) if nivel[k] < i.get("max", 10 ** 9)]
            if not op or min(op)[0] > saldo:
                break
            custo, k = min(op)
            saldo -= custo
            nivel[k] += 1
            renda *= e["itens"][k]["ganho"]
            rendem += e["itens"][k]["ganho"] > 1 or e["itens"][k]["cresce"] < 1  # poção não rende: comprar muitas é só dinheiro sobrando
            compras.append(dict(min=passo / 10, item=e["itens"][k]["nome"], nivel=nivel[k], custo=custo, renda=renda, rendem=rendem))
        if disparou(e, compras, renda):
            break
    return compras, saldo, renda


def avisos(e, compras, saldo, renda, minutos):
    a = []
    if not compras:
        return ["nada é comprado: tudo custa caro demais"]
    if infinito(e, compras, renda):
        quando = f"aos {compras[-1]['min']:.0f} min" if disparou(e, compras, renda) else f"depois de {minutos} min"
        return [f"ganho infinito: a renda cresce mais rápido que o custo e dispara {quando}. Ponha 'max', baixe o que já existe ou aumente 'cresce'"]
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


ITEM = {"nome": "x", "custo": 60000, "cresce": 1.45, "ganho": 1.18}  # caro, para o passo de 0,1 min não atrapalhar a medida


def espera_por_rodada(n):
    """Simula n itens iguais que se revezam e mede quanto a espera muda de uma rodada para a outra."""
    c, _, _ = simular({"ganho_por_min": 40, "itens": [dict(ITEM, max=8) for _ in range(n)]}, 40000)
    espera = [b["min"] - a["min"] for a, b in zip(c, c[1:])]
    return (espera[4 * n - 1] / espera[n - 1]) ** (1 / 3)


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
    for item in ({"cresce": 1.05, "ganho": 1.2}, {"cresce": 1.0, "ganho": 1.3}, {"cresce": 0.9, "ganho": 1.0}):
        mina = {"ganho_por_min": 100, "itens": [{"nome": "mina", "custo": 50, **item}]}
        try:
            achou = any("ganho infinito" in x for x in avisos(mina, *simular(mina, 120), 120))
        except ArithmeticError:  # a conta estourou: também é não avisar
            achou = False
        assert achou, f"ganho infinito passou sem aviso: {item}"
    for item in ({"cresce": 1.1, "ganho": 1.2, "max": 10000}, {"cresce": 1.05, "ganho": 1.2, "max": 1000}):
        mina = {"ganho_por_min": 100, "itens": [{"nome": "mina", "custo": 50, **item}]}
        try:
            a = avisos(mina, *simular(mina, 120), 120)
        except OverflowError as erro:
            raise AssertionError(f"'max' alto demais passou por limite: o simulador quebrou com {item}") from erro
        assert any("ganho infinito" in x for x in a), f"'max' alto demais passou por limite: {item} deu {a}"
    preso = {"ganho_por_min": 100, "itens": [{"nome": "mina", "custo": 50, "cresce": 1.05, "ganho": 1.2, "max": 20}]}
    assert not any("infinito" in x for x in avisos(preso, *simular(preso, 120), 120)), "com 'max', a renda para de crescer"
    feira = {"ganho_por_min": 1000, "itens": [{"nome": "arma", "custo": 1, "cresce": 1.05, "ganho": 1.2, "max": 5}, {"nome": "poção", "custo": 1, "cresce": 1, "ganho": 1}]}
    assert not any("infinito" in x for x in avisos(feira, *simular(feira, 5), 5)), "comprar 100 poções de uma vez não é ganho infinito"
    # Custo x 1,45 com renda x 1,18, comprando um item, dois ou três que se revezam: quanto a espera muda por rodada?
    medido = [espera_por_rodada(n) for n in (1, 2, 3)]
    for n, m in zip((1, 2, 3), medido):
        assert abs(m - 1.45 / 1.18 ** n) < 0.01, f"a simulação discorda da conta com {n} itens: {m:.3f}"
    skill = Path(__file__).resolve().parent.parent / "SKILL.md"
    if skill.exists():
        texto = skill.read_text(encoding="utf-8")
        dito = re.search(r"custo × 1,45 e renda × 1,18 já faz a espera crescer (\d+)% por compra", texto)
        assert dito and int(dito[1]) == round((medido[0] - 1) * 100), f"o SKILL.md não diz que custo x 1,45 com renda x 1,18 faz a espera crescer {medido[0] - 1:.0%} por compra"
        for n, m in zip((1, 2, 3), medido):
            linha = f"| {n} | {forca([ITEM] * n):.2f} | {'+' if m > 1 else '−'}{abs(m - 1):.0%} |".replace(".", ",")
            assert linha in texto, f"o SKILL.md não traz a espera medida: {linha}"
        c, s, _ = simular(EXEMPLO, 120)
        assert f"aos {c[-1]['min']:.0f} minutos e {s / 1000:.0f} mil" in texto, f"o SKILL.md não traz o resultado do exemplo: {c[-1]['min']:.0f} min, {s:.0f}"
    muro = {"ganho_por_min": 10, "itens": [{"nome": "x", "custo": 10, "cresce": 4, "ganho": 1.0}]}
    assert any("espera de" in x for x in avisos(muro, *simular(muro, 180), 180)), "espera longa passou sem aviso"
    # O limite da espera, dos dois lados: 15 min, ou 12% do jogo quando ele passa de 125 min. A segunda compra custa 10 × cresce, com renda de 10 por minuto.
    for minutos, espera, avisa in ((60, 14, False), (60, 16, True), (180, 21, False), (180, 23, True)):
        degrau = {"ganho_por_min": 10, "itens": [{"nome": "x", "custo": 10, "cresce": espera, "ganho": 1, "max": 2}]}
        assert any(f"espera de {espera} min" in x for x in avisos(degrau, *simular(degrau, minutos), minutos)) == avisa, f"em {minutos} min de jogo, espera de {espera} min {'passou sem aviso' if avisa else 'levou aviso'}"
    tarde = {"ganho_por_min": 10, "itens": [{"nome": "x", "custo": 100, "cresce": 1.2, "ganho": 1.1, "max": 20}]}
    assert avisos(tarde, *simular(tarde, 60), 60) == ["a primeira compra só vem aos 10 min"], "primeira compra tardia passou sem aviso"
    miuda = {"ganho_por_min": 100, "itens": [{"nome": "bala", "custo": 10, "cresce": 1, "ganho": 1}]}
    assert avisos(miuda, *simular(miuda, 60), 60) == ["600 compras em 60 min: cada uma vale pouco"], "compras demais e sem valor passaram sem aviso"
    assert avisos(EXEMPLO, *simular(EXEMPLO, 60), 60) == [], f"acusou a hora em que o exemplo vai bem: {avisos(EXEMPLO, *simular(EXEMPLO, 60), 60)}"
    try:
        simular({"ganho_por_min": 10, "itens": [{"nome": "x", "custo": 0, "cresce": 1.2, "ganho": 1}]}, 10)
        raise AssertionError("aceitou item de graça")
    except SystemExit as erro:
        assert "maiores que zero" in str(erro), erro
    with tempfile.TemporaryDirectory() as d:
        arq = Path(d) / "economia.json"

        def rodar(*args):
            with contextlib.redirect_stdout(io.StringIO()) as s:
                codigo = main(list(args))
            return codigo, s.getvalue()

        arq.write_text(rodar("--exemplo")[1], encoding="utf-8")
        codigo, saida = rodar(str(arq), "--minutos", "120")
        assert codigo == 0 and "força da renda: 0.89" in saida and "! tudo comprado aos 70 min" in saida, f"o exemplo não saiu como o SKILL.md conta: {codigo}"
        arq.write_text(json.dumps({"ganho_por_min": 100, "itens": [{"nome": "mina", "custo": 50, "cresce": 1.05, "ganho": 1.2}]}), encoding="utf-8")
        codigo, saida = rodar(str(arq), "--minutos", "120")
        assert codigo == 1, "ganho infinito saiu com código 0"
        assert "dispara aos 4 min" in saida, f"não disse em que minuto a conta dispara: {saida.splitlines()[-1]}"
    print("ok")


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivo", nargs="?")
    p.add_argument("--minutos", type=int, default=180)
    p.add_argument("--exemplo", action="store_true")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args(argv)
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
    print(f"força da renda: {forca(e['itens']):.2f}  (abaixo de 1 a espera cresce; acima de 1 ela encolhe)")
    for x in avisos(e, c, s, r, a.minutos):
        print("!", x)
    return 1 if infinito(e, c, r) else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
