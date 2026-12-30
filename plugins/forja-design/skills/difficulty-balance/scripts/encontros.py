#!/usr/bin/env python3
"""Simula encontros em tempo real com jogadores de habilidades diferentes e mostra onde a dificuldade salta. Turnos e cartas são com sequencia.py.

Uso:
  python3 encontros.py fase.json [--partidas 2000]
  python3 encontros.py --exemplo > fase.json
  python3 encontros.py --teste

fase.json: { "jogador": {"vida":100,"dps":25}, "cura_entre": 0.3,
             "encontros": [ {"nome":"sala 1","inimigos":[{"vida":40,"dano":10,"intervalo":1.5}], "juntos":2} ] }
"""
import argparse
import json
import math
import random
import re
import sys
from pathlib import Path

PERFIS = {"iniciante": dict(esquiva=0.35, mira=0.50), "médio": dict(esquiva=0.60, mira=0.72), "experiente": dict(esquiva=0.85, mira=0.90)}
EXEMPLO = {"jogador": {"vida": 100, "dps": 25}, "cura_entre": 0.35, "encontros": [
    {"nome": "sala 1", "juntos": 1, "inimigos": [{"vida": 40, "dano": 8, "intervalo": 1.6}] * 2},
    {"nome": "sala 2", "juntos": 2, "inimigos": [{"vida": 40, "dano": 8, "intervalo": 1.6}] * 4},
    {"nome": "sala 3", "juntos": 2, "inimigos": [{"vida": 60, "dano": 10, "intervalo": 1.5}] * 4},
    {"nome": "chefe", "juntos": 1, "inimigos": [{"vida": 450, "dano": 18, "intervalo": 1.8}]}]}


def lutar(vida, jogador, enc, perfil, r):
    """Devolve (vida restante, segundos). Passos de 0,1 s; no máximo 'juntos' atacam ao mesmo tempo."""
    fila = [dict(i, resta=i["vida"], prox=r.uniform(0.3, i["intervalo"])) for i in enc["inimigos"]]
    t = 0.0
    while fila and vida > 0 and t < 600:
        t += 0.1
        fila[0]["resta"] -= jogador["dps"] * 0.1 * perfil["mira"] * r.uniform(0.7, 1.3)
        if fila[0]["resta"] <= 0:
            fila.pop(0)
        for i in fila[:enc.get("juntos", 2)]:
            i["prox"] -= 0.1
            if i["prox"] <= 0:
                i["prox"] += i["intervalo"] * r.uniform(0.8, 1.2)
                if r.random() > perfil["esquiva"]:
                    vida -= i["dano"]
    return max(0.0, vida), t


def simular(fase, partidas=2000, semente=1):
    saida = {}
    for nome, perfil in PERFIS.items():
        r = random.Random(semente)
        chegou = [0] * len(fase["encontros"])
        venceu, vida_fim, tempo = chegou[:], [0.0] * len(chegou), [0.0] * len(chegou)
        for _ in range(partidas):
            total = vida = float(fase["jogador"]["vida"])
            for k, enc in enumerate(fase["encontros"]):
                chegou[k] += 1
                vida, t = lutar(vida, fase["jogador"], enc, perfil, r)
                tempo[k] += t
                if vida <= 0:
                    break
                venceu[k] += 1
                vida_fim[k] += vida / total
                vida = min(total, vida + total * fase.get("cura_entre", 0))
        saida[nome] = [dict(vence=venceu[k] / chegou[k] if chegou[k] else None, vida=vida_fim[k] / venceu[k] if venceu[k] else 0, tempo=tempo[k] / chegou[k] if chegou[k] else 0) for k in range(len(chegou))]
    return saida


def avisos(fase, res):
    a, m, ini = [], res["médio"], res["iniciante"]
    for k, e in enumerate(fase["encontros"]):
        v = m[k]["vence"]
        if v is None:
            a.append(f"{e['nome']}: o jogador médio nunca chega aqui")
        elif v < 0.35:
            a.append(f"{e['nome']}: o jogador médio vence só {v:.0%}")
        if k and v is not None and m[k - 1]["vence"] and m[k - 1]["vence"] - v > 0.35:
            a.append(f"{e['nome']}: salto de dificuldade ({m[k - 1]['vence']:.0%} para {v:.0%})")
    # A média esconde quem desiste primeiro: o iniciante tem avisos só dele.
    muro = next((k for k, x in enumerate(ini) if (x["vence"] or 0) < 0.05), None)
    if muro is not None:
        a.append(f"{fase['encontros'][muro]['nome']}: o iniciante trava aqui (vence {ini[muro]['vence'] or 0:.0%})")
    chega = math.prod(x["vence"] or 0 for x in ini[:len(ini) // 2])
    if chega < 0.5:
        a.append(f"só {chega:.0%} dos iniciantes chegam ao meio da fase")
    if all((x["vence"] or 0) > 0.98 for x in ini):
        a.append("até o iniciante quase nunca perde: falta tensão")
    return a


def conferir_tabela(skill):
    """Compara a tabela e os avisos de exemplo do SKILL.md com o que o simulador dá hoje."""
    res = simular(EXEMPLO)
    linhas = re.findall(r"^\| ([^|]+?) \| (\d+)% \| (\d+)% \| (\d+)% \|$", skill, re.M)
    certo = [(e["nome"], *(f"{x[k]['vence'] or 0:.0%}"[:-1] for x in res.values())) for k, e in enumerate(EXEMPLO["encontros"])]
    assert linhas == certo, f"a tabela do SKILL.md difere do simulador: {linhas} e {certo}"
    assert "\n".join(f"! {x}" for x in avisos(EXEMPLO, res)) in skill, f"os avisos do SKILL.md diferem do simulador: {avisos(EXEMPLO, res)}"
    menos, cura = json.loads(json.dumps(EXEMPLO)), dict(EXEMPLO, cura_entre=1)
    menos["encontros"][1]["juntos"] = menos["encontros"][2]["juntos"] = 1
    r = simular(menos)
    for v, onde in ((r["iniciante"][2], "da sala 3"), (r["médio"][3], "do chefe"), (simular(cura)["iniciante"][2], "da sala 3")):
        assert f"{v['vence']:.0%} {onde}" in skill, f"o SKILL.md não traz o conserto medido: {v['vence']:.0%} {onde}"


def testar():
    res = simular(EXEMPLO, 400)
    for k in range(4):
        v = [res[p][k]["vence"] or 0 for p in ("iniciante", "médio", "experiente")]
        assert v[0] <= v[1] + 0.05 and v[1] <= v[2] + 0.05, f"habilidade não ajudou no encontro {k}: {v}"
    assert simular(EXEMPLO, 100) == simular(EXEMPLO, 100), "não é determinístico"
    duro = json.loads(json.dumps(EXEMPLO))
    duro["encontros"][1]["inimigos"] = [{"vida": 200, "dano": 40, "intervalo": 0.8}] * 4
    assert any("sala 2" in x for x in avisos(duro, simular(duro, 200)))
    normal = avisos(EXEMPLO, simular(EXEMPLO, 400))
    assert any("sala 3" in x and "iniciante trava" in x for x in normal), "sala que nenhum iniciante vence passou sem aviso"
    apertado = {"jogador": EXEMPLO["jogador"], "cura_entre": 1, "encontros": [{"nome": n, "juntos": 2, "inimigos": [{"vida": 40, "dano": 10, "intervalo": 1.4}] * 4} for n in "abcd"]}
    res = simular(apertado, 400)
    assert all(x["vence"] > 0.05 for x in res["iniciante"]), "o caso de teste precisa de salas difíceis, não impossíveis"
    assert any("chegam ao meio" in x for x in avisos(apertado, res)), "poucos iniciantes chegam ao meio e ninguém avisou"
    skill = Path(__file__).resolve().parent.parent / "SKILL.md"
    if skill.exists():
        conferir_tabela(skill.read_text(encoding="utf-8"))
    facil = json.loads(json.dumps(EXEMPLO))
    facil["jogador"]["vida"] = 9999
    assert any("tensão" in x for x in avisos(facil, simular(facil, 100)))
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("fase", nargs="?")
    p.add_argument("--partidas", type=int, default=2000)
    p.add_argument("--exemplo", action="store_true")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    if a.exemplo:
        return print(json.dumps(EXEMPLO, indent=1, ensure_ascii=False))
    if not a.fase:
        p.error("informe a fase.json (veja --exemplo)")
    fase = json.loads(Path(a.fase).read_text(encoding="utf-8"))
    res = simular(fase, a.partidas)
    print(f"{'encontro':14}" + "".join(f"{n:>26}" for n in PERFIS) + "\n" + " " * 14 + f"{'vence   vida   tempo':>26}" * 3)
    for k, e in enumerate(fase["encontros"]):
        print(f"{e['nome']:14}" + "".join((f"{x[k]['vence']:>11.0%}{x[k]['vida']:>7.0%}{x[k]['tempo']:>7.0f}s" if x[k]["vence"] is not None else f"{'não chega':>26}") for x in res.values()))
    for x in avisos(fase, res):
        print("!", x)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
