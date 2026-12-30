#!/usr/bin/env python3
"""Tabela de golpes: quantos acertos e segundos para matar, e quais golpes não têm resposta possível.

Uso:
  python3 combate.py golpes.csv --vida 100 --armadura 20
  python3 combate.py --teste

CSV com cabeçalho: nome,dano,preparo,ativo,recuperacao,atordoa   (tempos em quadros de 60 FPS)
Coluna opcional: alcance, na unidade do jogo. Sem ela, todos os golpes alcançam o mesmo.
"""
import argparse
import csv
import io
import math
import sys

REACAO = 15  # 250 ms: tempo de reação visual comum, em quadros
FOLGA = 3  # quadros de tolerância no preparo: ser 1 quadro mais rápido não justifica um golpe fraco. Ponto de partida
FOLGA_DANO = 1.15  # tirar até 15% a mais em uma brecha também não justifica o golpe. Ponto de partida
JANELA = 180  # quadros: compara o dano em qualquer brecha de até 3 s
DPS_DISPARADO = 1.5  # com DPS 1,5 vez maior, a vantagem em quadros do outro golpe deixa de ser motivo. Ponto de partida


def dano_final(dano, armadura):
    """Redução que nunca chega a 100% e em que cada ponto de armadura vale o mesmo em vida efetiva."""
    return dano * 100 / (100 + armadura)


def dano_ate(g, quadros):
    """Dano de quem repete o golpe desde o quadro zero e para no quadro pedido."""
    if quadros < g["preparo"]:
        return 0
    return g["dano"] * (1 + (quadros - g["preparo"]) // (g["preparo"] + g["ativo"] + g["recuperacao"]))


def substitui(a, b):
    """a cobre todos os motivos para usar b, com as folgas acima: alcance, dano em qualquer brecha e vantagem em quadros."""
    ga, gb = a["golpe"], b["golpe"]
    if ga.get("alcance", 0) < gb.get("alcance", 0) or a["dps"] < b["dps"]:
        return False
    if any(FOLGA_DANO * dano_ate(ga, q + FOLGA) < dano_ate(gb, q) for q in range(JANELA)):
        return False
    return a["vantagem"] >= b["vantagem"] - FOLGA or a["dps"] >= DPS_DISPARADO * b["dps"]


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
        saida.append(dict(nome=g["nome"], dano=d, acertos=acertos, tempo=tempo, dps=d * 60 / total, vantagem=vantagem, avisos=avisos, golpe=g))
    for s in saida:
        # Se os dois se substituem, são quase iguais, e nenhum domina o outro.
        vencidos = [o["nome"] for o in saida if o is not s and substitui(s, o) and not substitui(o, s)]
        for o in saida:
            if o["nome"] in vencidos:
                o["avisos"].append(f"nunca vale a pena: {s['nome']} cobre qualquer brecha em que ele serviria")
        if len(saida) > 2 and len(vencidos) == len(saida) - 1:
            s["avisos"].append("é dominante: os outros golpes perdem o sentido")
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
    # Domínio, golpe a golpe: avisos(tabela)[nome] junta os avisos de cada um.
    avisos = lambda linhas, cab=base: {x["nome"]: " / ".join(x["avisos"]) for x in analisar(ler(cab + linhas), 100, 0)}
    assert "dominante" in avisos("a,20,4,2,8,5\nb,10,9,2,20,5\nc,15,12,2,20,5\n")["a"]
    # corte tem 86 de DPS contra 36, 12 e 6; toque é inútil e só 1 quadro mais rápido.
    corte = "corte,30,6,3,12,5\npesado,30,20,4,26,30\nmedio,8,12,3,25,10\ntoque,1,5,2,3,5\n"
    assert "dominante" in avisos(corte)["corte"], "golpe dominante passou sem aviso porque outro golpe era 1 quadro mais rápido"
    assert all("nunca vale a pena: corte" in avisos(corte)[n] for n in ("pesado", "medio", "toque")), avisos(corte)
    # Com 1 ponto a mais, o pesado só ganha nas brechas de 20 a 23 quadros. Com 36, tira 20% a mais ali, e isso já é motivo.
    quase = "corte,30,6,3,12,5\npesado,31,20,4,26,30\nmedio,8,12,3,25,10\n"
    assert "dominante" in avisos(quase)["corte"] and "nunca" in avisos(quase)["pesado"], "golpe dominante calado porque outro tira 1 ponto a mais em uma brecha curta"
    assert not avisos(quase.replace("31", "36"))["pesado"], "o pesado tira 20% a mais em uma brecha curta"
    # Quem tem um motivo não leva aviso: alcance, dano em uma brecha curta ou vantagem para continuar o combo.
    com_alcance = "nome,dano,preparo,ativo,recuperacao,atordoa,alcance\n"
    assert "nunca" in avisos("leve,10,6,3,12,14,1\ninvestida,10,14,4,22,14,1\n", com_alcance)["investida"]
    assert not any(avisos("leve,10,6,3,12,14,1\ninvestida,10,14,4,22,14,4\n", com_alcance).values()), "a investida alcança mais longe"
    assert not any(avisos("leve,10,6,3,12,14\npesado,40,20,4,56,30\n").values()), "o pesado tira mais em uma brecha curta"
    assert not any(avisos("forte,14,6,3,18,10\nabre,12,6,3,15,20\n").values()), "o golpe que abre o combo tem motivo"
    assert not any(avisos("um,10,6,3,12,14\ndois,10,7,3,11,14\n").values()), "golpes quase iguais não dominam um ao outro"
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
