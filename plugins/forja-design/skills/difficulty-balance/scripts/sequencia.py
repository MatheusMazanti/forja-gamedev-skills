#!/usr/bin/env python3
"""Lutas por turnos em sequência, com vida que não volta inteira: cartas, RPG, masmorra. Três robôs jogam a corrida, e a tabela diz se está fácil ou impossível.

Uso:
  python3 sequencia.py --exemplo > corrida.json
  python3 sequencia.py corrida.json [--partidas 2000] [--alavancas]   antes de existir jogo: um modelo em que cada ação ataca ou defende
  python3 sequencia.py --medido medido.json                           com o jogo pronto: a vida no fim de cada luta, gravada pelos seus robôs
  python3 sequencia.py --teste

corrida.json: { "heroi": {"vida": 50, "acoes": 3, "ataque": 6, "defesa": 5, "mao": 5, "cartas": {"ataque": 5, "defesa": 5}},
                "lutas": [ {"nome": "lobo", "vida": 38, "plano": [9, 9, 6], "cura": 10, "ganha": {"ataque": 1}} ] }
  plano: o dano de cada turno do inimigo, em roda; 0 é turno de preparo. cresce: quanto os golpes sobem a cada volta. cura e ganha: o que vem depois da luta.
  ganha sobe acoes, ataque, defesa ou mao daí em diante. Mais vida, escreva em cura: o máximo não muda.
  mao e cartas: só em jogo de cartas. Sem elas, toda ação pode atacar ou defender.
medido.json:  { "vida": 50, "lutas": [{"nome": "lobo", "cura": 10}], "corridas": {"simples": [[42, 30, 0]], "medio": [[44]], "bom": [[46]]} }
  Uma lista por corrida, com a vida no fim de cada luta; 0 é onde ela acabou.
"""
import argparse
import json
import math
import random
import sys
from pathlib import Path

# Quanto da corrida cada robô deve vencer. Ponto de partida: ajuste ao seu jogo e, depois, a gente de verdade.
FAIXAS = {"simples": (0.0, 0.15), "medio": (0.25, 0.55), "bom": (0.80, 0.95)}
NOMES = {"simples": "simples", "medio": "médio", "bom": "bom"}
EXEMPLO = {"heroi": {"vida": 50, "acoes": 3, "ataque": 6, "defesa": 5, "mao": 5, "cartas": {"ataque": 5, "defesa": 5}}, "lutas": [
    {"nome": "lobo", "vida": 38, "plano": [9, 6, 6], "cresce": 2, "cura": 10}, {"nome": "javali", "vida": 52, "plano": [0, 18, 9], "cresce": 1, "cura": 10},
    {"nome": "alcateia", "vida": 64, "plano": [12, 0, 13], "cresce": 2, "cura": 10, "ganha": {"ataque": 1}}, {"nome": "urso", "vida": 74, "plano": [6, 17, 9], "cresce": 2, "cura": 10},
    {"nome": "velho", "vida": 90, "plano": [0, 10, 14, 19], "cresce": 2}]}


def maos(h):
    """[(chance, cartas de ataque, cartas de defesa)] de uma mão. Sem baralho, uma mão só, em que tudo dá."""
    if not h.get("cartas"):
        return [(1.0, h["acoes"], h["acoes"])]
    a, d, n = h["cartas"]["ataque"], h["cartas"]["defesa"], h["mao"]
    n = min(n, a + d)
    return [(math.comb(a, k) * math.comb(d, n - k) / math.comb(a + d, n), k, n - k) for k in range(max(0, n - d), min(a, n) + 1)]


def golpe(luta, t):
    """O dano do turno t. cresce: a cada volta do plano, os golpes sobem isto; sem ele, quem só se defende nunca perde."""
    n = luta["plano"][t % len(luta["plano"])]
    return n + luta.get("cresce", 0) * (t // len(luta["plano"])) if n else 0


def custo_do_plano(h, luta, turnos=40):
    """futuro[t][resta]: a vida que ainda sai, em média, de quem joga do melhor jeito a partir do turno t. De trás para frente."""
    vida, possiveis = luta["vida"], maos(h)
    futuro = [[0.0] * (vida + 1) for _ in range(turnos)] + [[0.0] + [500.0] * vida]
    for t in range(turnos - 1, -1, -1):
        for resta in range(1, vida + 1):
            futuro[t][resta] = sum(p * min(preco(h, luta, futuro, t, resta, n, d) for n in range(min(h["acoes"], a) + 1)) for p, a, d in possiveis)
    return futuro


def preco(h, luta, futuro, t, resta, n, d):
    """Atacar n vezes agora e defender com o resto: o que sai já, mais o que ainda vai sair."""
    sobra = resta - n * h["ataque"]
    return 0.0 if sobra <= 0 else max(0, golpe(luta, t) - h["defesa"] * min(h["acoes"] - n, d)) + futuro[min(t + 1, len(futuro) - 1)][sobra]


def escolher(robo, h, luta, futuro, t, resta, a, d, r):
    """Quantas ações o robô gasta atacando; o resto defende."""
    maximo = min(h["acoes"], a)
    if robo == "simples":  # as primeiras cartas da mão, sem olhar o inimigo
        return sum(r.sample([1] * a + [0] * d, min(h["acoes"], a + d)))
    if robo == "medio":  # olha o golpe que vem: defende o que dá, e ataca com o resto. Se dá para acabar agora, acaba
        return maximo if maximo * h["ataque"] >= resta else min(maximo, max(0, h["acoes"] - min(d, math.ceil(golpe(luta, t) / h["defesa"]))))
    return min(range(maximo + 1), key=lambda n: preco(h, luta, futuro, t, resta, n, d))  # troca vida de agora por luta mais curta


def simular(corrida, partidas=2000, semente=1, robos=tuple(FAIXAS)):
    """As corridas de cada robô, no formato de medido.json."""
    saida = {robo: [] for robo in robos}
    preparo, h = [], dict(corrida["heroi"])
    for luta in corrida["lutas"]:
        preparo.append((dict(h), luta, custo_do_plano(h, luta) if "bom" in robos else None, maos(h)))
        for campo, n in luta.get("ganha", {}).items():
            h[campo] += n
    for robo, corridas in saida.items():
        r = random.Random(semente)
        for _ in range(partidas):
            vida, fins = corrida["heroi"]["vida"], []
            for h, luta, futuro, possiveis in preparo:
                resta, t, pesos = luta["vida"], 0, [p for p, _, _ in possiveis]
                while resta > 0 and vida > 0 and t < 200:
                    _, a, d = r.choices(possiveis, pesos)[0]
                    n = escolher(robo, h, luta, futuro, t, resta, a, d, r)
                    resta -= n * h["ataque"]
                    if resta > 0:
                        vida -= max(0, golpe(luta, t) - h["defesa"] * min(h["acoes"] - n, d))
                    t += 1
                fins.append(max(0, vida) if resta <= 0 else 0)
                if not fins[-1]:
                    break
                vida = min(corrida["heroi"]["vida"], vida + luta.get("cura", 0))
            corridas.append(fins)
    return {"vida": corrida["heroi"]["vida"], "lutas": [{"nome": x["nome"], "cura": x.get("cura", 0)} for x in corrida["lutas"]], "corridas": saida}


def resumir(m):
    """Por robô: a fração das corridas que ele vence e, por luta, a fração que vence e a vida que sai."""
    saida, total = {}, len(m["lutas"])
    for robo, corridas in m["corridas"].items():
        lutas = []
        for k in range(total):
            chegou = [c for c in corridas if len(c) > k]
            antes = [min(m["vida"], c[k - 1] + m["lutas"][k - 1].get("cura", 0)) if k else m["vida"] for c in chegou]
            lutas.append({"chega": len(chegou), "vence": sum(c[k] > 0 for c in chegou) / len(chegou) if chegou else None, "perde": sum(a - c[k] for a, c in zip(antes, chegou)) / len(chegou) if chegou else 0})
        saida[robo] = {"corrida": sum(len(c) == total and c[-1] > 0 for c in corridas) / len(corridas), "partidas": len(corridas), "lutas": lutas}
    return saida


def orcamento(m):
    """A vida que uma luta pode levar, em média, para a corrida caber na vida: a última cura não ajuda ninguém."""
    curas = sum(x.get("cura", 0) for x in m["lutas"][:-1])
    return (m["vida"] + curas) / len(m["lutas"]), curas


def avisos(m, res):
    a, nomes = [], [x["nome"] for x in m["lutas"]]
    dizeres = {"simples": (None, "quem não olha o inimigo vence {v}: a escolha não pesa. Ponha um golpe que só a defesa segura"),
               "medio": ("o médio vence só {v} das corridas", "o médio vence {v} das corridas: falta tensão"),
               "bom": ("quem planeja vence só {v}: a sorte pesa mais que a jogada", "quem planeja vence {v} e quase não perde: ofereça um modo mais difícil")}
    for robo, x in res.items():
        baixo, alto = FAIXAS[robo]
        texto = dizeres[robo][0] if x["corrida"] < baixo else dizeres[robo][1] if x["corrida"] > alto else None
        if texto:
            a.append(texto.format(v=f"{x['corrida']:.0%}"))
    if "simples" in res:
        meio = len(nomes) // 2
        chega = res["simples"]["lutas"][meio]["chega"] / res["simples"]["partidas"]
        if chega < 0.5:
            a.append(f"só {chega:.0%} das corridas do simples chegam a {nomes[meio]}: quem está aprendendo não vê o meio do jogo")
    if "medio" in res:
        lutas = res["medio"]["lutas"]
        for k in range(1, len(lutas)):
            antes, agora = lutas[k - 1]["vence"], lutas[k]["vence"]
            if agora is not None and antes - agora > 0.35:
                a.append(f"{nomes[k]}: salto de dificuldade para o médio ({antes:.0%} para {agora:.0%})")
        mortes = [x["chega"] * (1 - x["vence"]) if x["chega"] else 0 for x in lutas]
        pior = max(range(len(lutas)), key=mortes.__getitem__)
        if res["medio"]["corrida"] < FAIXAS["medio"][0] and mortes[pior] / sum(mortes) > 0.5:
            a.append(f"{mortes[pior] / sum(mortes):.0%} das derrotas do médio são em {nomes[pior]}: comece o ajuste por ela")
    return a


def tabela(m, res):
    linhas = [f"{'':12}" + "".join(f"{NOMES[r]:>16}" for r in res), f"{'luta':12}" + f"{'vence   perde':>16}" * len(res)]
    for k, luta in enumerate(m["lutas"]):
        linhas.append(f"{luta['nome']:12}" + "".join(f"{x['lutas'][k]['vence']:>8.0%}{x['lutas'][k]['perde']:>8.0f}" if x["lutas"][k]["chega"] else f"{'não chega':>16}" for x in res.values()))
    linhas.append(f"{'corrida':12}" + "".join(f"{x['corrida']:>8.0%}{'':8}" for x in res.values()).rstrip())
    linhas.append(f"{'faixa':12}" + "".join(f"{f'{FAIXAS[r][0]:.0%} a {FAIXAS[r][1]:.0%}':>16}" for r in res))
    por_luta, curas = orcamento(m)
    linhas.append(f"orçamento: {por_luta:.0f} de vida por luta ({m['vida']} de vida e {curas} de cura, em {len(m['lutas'])} lutas)")
    return "\n".join(linhas + [f"! {x}" for x in avisos(m, res)])


def alavancas(corrida, partidas=2000):
    """Quanto a corrida do médio muda com 10% a menos, ou a mais, em um número só, a favor de quem joga."""
    def com(muda):
        c = json.loads(json.dumps(corrida))
        muda(c)
        return resumir(simular(c, partidas, robos=("medio",)))["medio"]["corrida"]

    def golpes(c):
        for x in c["lutas"]:
            x["plano"] = [round(n * 0.9) for n in x["plano"]]

    def inimigo(c):
        for x in c["lutas"]:
            x["vida"] = round(x["vida"] * 0.9)

    def cura(c):
        for x in c["lutas"]:
            x["cura"] = round(x.get("cura", 0) * 1.1)

    def heroi(c):
        c["heroi"]["vida"] = round(c["heroi"]["vida"] * 1.1)
    antes = com(lambda c: None)
    return antes, [(nome, com(f)) for nome, f in (("golpes do inimigo, 10% a menos", golpes), ("vida do inimigo, 10% a menos", inimigo), ("vida do herói, 10% a mais", heroi), ("cura entre as lutas, 10% a mais", cura))]


def conferir(m):
    """Problemas no arquivo, antes de a conta sair errada."""
    lutas = m.get("lutas") if isinstance(m, dict) else None
    if not lutas or any("nome" not in x for x in lutas):
        return ["falta 'lutas', com o nome de cada uma (veja --help)"]
    if "corridas" in m:
        ruins = [r for r in m["corridas"] if r not in FAIXAS]
        erros = [f"robô desconhecido: {r}. Use {', '.join(FAIXAS)}" for r in ruins]
        erros += [f"{r}: sem corridas" for r, c in m["corridas"].items() if not c]
        erros += [f"{r}, corrida {k + 1}: {c} não bate com {len(lutas)} lutas. São as vidas no fim de cada uma, e 0 só na última jogada" for r, cs in m["corridas"].items() for k, c in enumerate(cs)
                  if not c or len(c) > len(lutas) or 0 in c[:-1] or (len(c) < len(lutas) and c[-1] != 0)][:3]
        return erros + ([] if m.get("vida") else ["falta 'vida', a do herói no começo"])
    h = m.get("heroi", {})
    erros = [f"heroi: falta '{k}'" for k in ("vida", "acoes", "ataque", "defesa") if not isinstance(h.get(k), int) or h[k] < 1]
    if h.get("cartas") and not h.get("mao"):
        erros.append("heroi: com 'cartas', falta 'mao'")
    erros += [f"{x['nome']}: 'ganha' não sabe subir '{k}', só acoes, ataque, defesa ou mao" for x in lutas for k in x.get("ganha", {}) if k not in ("acoes", "ataque", "defesa", "mao") or k not in h]
    return erros + [f"{x['nome']}: 'vida' e 'plano' precisam de números inteiros" for x in lutas if not isinstance(x.get("vida"), int) or not x.get("plano") or not all(isinstance(n, int) for n in x["plano"])]


def conferir_texto(skill):
    """As tabelas do SKILL.md saem daqui."""
    m = simular(EXEMPLO)
    saida = tabela(m, resumir(m))
    assert saida in skill, f"o SKILL.md não traz a saída do exemplo:\n{saida}"
    antes, linhas = alavancas(EXEMPLO)
    for nome, depois in linhas:
        assert f"| {nome} | {antes:.0%} para {depois:.0%} |" in skill, f"o SKILL.md não traz a alavanca: | {nome} | {antes:.0%} para {depois:.0%} |"
    contas = " | ".join(f"{0.4 ** (1 / n):.0%}" for n in (3, 5, 8, 15))
    assert contas in skill, f"o SKILL.md não traz a conta por luta: {contas}"
    faixas = [f"{a:.0%} a {b:.0%}" for a, b in FAIXAS.values()]
    assert all(f in skill for f in faixas), f"as faixas do SKILL.md não são as do script: {faixas}"


def testar():
    livre = {"vida": 100, "acoes": 3, "ataque": 10, "defesa": 5}
    # À mão: 30 de vida e golpe de 12. Tudo no ataque acaba no primeiro turno, sem perder nada.
    assert custo_do_plano(livre, {"vida": 30, "plano": [12]})[0][30] == 0, "não viu que dá para acabar no primeiro turno"
    # 40 de vida, golpes de 0 e 40: bate 30 no preparo e acaba no turno seguinte. Quem se defende no preparo apanha 25 depois.
    assert custo_do_plano(livre, {"vida": 40, "plano": [0, 40]})[0][40] == 0, "não aproveitou o turno de preparo"
    # 60 de vida e golpe de 15: três defesas seguram tudo, mas não matam; dois turnos de ataque levam um golpe.
    assert custo_do_plano(livre, {"vida": 60, "plano": [15]})[0][60] == 15, "a conta de atacar ou defender errou"
    assert abs(sum(p for p, _, _ in maos(EXEMPLO["heroi"])) - 1) < 1e-9 and maos({"acoes": 1, "mao": 2, "cartas": {"ataque": 2, "defesa": 2}})[1][0] == 4 / 6, "as chances da mão não somam 1"

    # A vida que sobra passa para a luta seguinte, com a cura no meio, e sem passar do máximo.
    um = {"heroi": {"vida": 100, "acoes": 1, "ataque": 10, "defesa": 1}, "lutas": [{"nome": n, "vida": 20, "plano": [30], "cura": c} for n, c in (("a", 10), ("b", 0), ("c", 0), ("d", 0))]}
    m = simular(um, 5)
    assert m["corridas"]["medio"][0][:1] == [71] or m["corridas"]["bom"][0] == [70, 50, 20, 0], f"a vida não passou de uma luta para a outra: {m['corridas']}"
    res = resumir(m)
    assert [round(x["perde"]) for x in res["bom"]["lutas"]] == [30, 30, 30, 20] and res["bom"]["corrida"] == 0, f"a vida perdida por luta saiu errada: {res['bom']}"
    assert orcamento({"vida": 50, "lutas": [{"cura": 10}, {"cura": 10}, {"cura": 99}]}) == (70 / 3, 20), "o orçamento contou a cura depois da última luta"

    # Olhar o inimigo e planejar valem alguma coisa; a mesma semente dá a mesma tabela.
    res = resumir(simular(EXEMPLO, 500))
    assert res["simples"]["corrida"] < res["medio"]["corrida"] < res["bom"]["corrida"], f"jogar melhor não venceu mais: {[x['corrida'] for x in res.values()]}"
    assert all(a["perde"] >= b["perde"] - 0.5 for a, b in zip(res["medio"]["lutas"], res["bom"]["lutas"]) if a["vence"] == 1), "quem planeja perdeu mais vida que o médio"
    assert simular(EXEMPLO, 50) == simular(EXEMPLO, 50), "não é determinístico"
    assert all(FAIXAS[r][0] <= x["corrida"] <= FAIXAS[r][1] for r, x in res.items()), f"o exemplo saiu das faixas: {[x['corrida'] for x in res.values()]}"

    # Os avisos, com corridas escritas à mão.
    def diz(**corridas):
        x = {"vida": 50, "lutas": [{"nome": n, "cura": 0} for n in "abcd"], "corridas": corridas}
        assert not conferir(x), conferir(x)
        return " | ".join(avisos(x, resumir(x)))
    vence, na2, na4 = [40, 30, 20, 10], [30, 0], [40, 30, 20, 0]
    assert "a escolha não pesa" in diz(simples=[vence] * 3 + [na4] * 7), "o robô simples vence demais, e ninguém avisou"
    assert "não vê o meio do jogo" in diz(simples=[na2] * 6 + [na4] * 4), "o simples não chega ao meio, e ninguém avisou"
    ruim = diz(medio=[vence] * 2 + [na4] * 8)
    assert "o médio vence só 20%" in ruim and "d: salto de dificuldade para o médio (100% para 20%)" in ruim and "100% das derrotas do médio são em d" in ruim, f"o médio perde tudo na última, e o aviso foi: {ruim}"
    assert "a sorte pesa mais" in diz(bom=[vence] * 7 + [na4] * 3) and "modo mais difícil" in diz(bom=[vence] * 10), "o robô bom fora da faixa passou sem aviso"
    assert diz(simples=[vence] + [na4] * 19, medio=[vence] * 8 + [na2] * 4 + [[40, 30, 0]] * 4 + [na4] * 4, bom=[vence] * 9 + [na4]) == "", "avisou sem motivo"

    # Arquivo errado diz o que falta.
    for ruim, texto in (({}, "falta 'lutas'"), ({"heroi": {}, "lutas": [{"nome": "a", "vida": 3, "plano": [1]}]}, "falta 'acoes'"), (dict(um, lutas=[{"nome": "a", "vida": 3}]), "'plano'"), (dict(um, lutas=[{"nome": "a", "vida": 3, "plano": [1], "ganha": {"vida": 5}}]), "não sabe subir 'vida'"),
                        ({"vida": 9, "lutas": [{"nome": "a"}, {"nome": "b"}], "corridas": {"bom": [[9]]}}, "não bate com 2 lutas"), ({"vida": 9, "lutas": [{"nome": "a"}], "corridas": {"otimo": [[9]]}}, "robô desconhecido")):
        assert texto in " ".join(conferir(ruim)), f"o arquivo errado passou: {texto}"
    skill = Path(__file__).resolve().parent.parent / "SKILL.md"
    if skill.exists():
        conferir_texto(skill.read_text(encoding="utf-8"))
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("corrida", nargs="?")
    p.add_argument("--medido")
    p.add_argument("--partidas", type=int, default=2000)
    p.add_argument("--alavancas", action="store_true")
    p.add_argument("--exemplo", action="store_true")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    if a.exemplo:
        lutas = ",\n".join(f"  {json.dumps(x, ensure_ascii=False)}" for x in EXEMPLO["lutas"])  # uma linha por luta: o arquivo é para editar à mão
        return print(f'{{ "heroi": {json.dumps(EXEMPLO["heroi"])},\n "lutas": [\n{lutas} ] }}')
    if not (a.corrida or a.medido):
        p.error("informe a corrida.json (veja --exemplo) ou --medido medido.json")
    try:
        dados = json.loads(Path(a.medido or a.corrida).read_text(encoding="utf-8"))
        erros = conferir(dados)
    except (OSError, ValueError) as e:
        erros = [str(e)]
    if not erros and a.medido and "corridas" not in dados:
        erros = ["falta 'corridas': este arquivo é para rodar sem --medido"]
    if erros:
        sys.exit("\n".join(f"ERRO  {e}" for e in erros))
    m = dados if a.medido else simular(dados, a.partidas)
    print(tabela(m, resumir(m)))
    if a.alavancas and not a.medido:
        antes, linhas = alavancas(dados, a.partidas)
        print(f"\no médio vence {antes:.0%} da corrida. Com uma mudança só:\n" + "\n".join(f"  {nome}: {depois:.0%}" for nome, depois in linhas))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
