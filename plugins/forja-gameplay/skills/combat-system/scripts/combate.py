#!/usr/bin/env python3
"""Tabela de golpes: quantos acertos e segundos para matar, e quais golpes não têm resposta possível.

Uso:
  python3 combate.py golpes.csv --vida 100 --armadura 20
  python3 combate.py --teste

CSV com cabeçalho: nome,dano,preparo,ativo,recuperacao,atordoa   (tempos em quadros de 60 FPS)
Coluna opcional: alcance, na unidade do jogo. Sem ela, todos os golpes alcançam o mesmo.
"""
import argparse
import contextlib
import csv
import io
import math
import sys
import tempfile
from pathlib import Path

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


def lutar(g, vida):
    """A mesma luta, quadro a quadro, para conferir as contas: (acertos, quadro da morte, vantagem, preso até o fim)."""
    t = golpe = acertos = 0  # golpe: quantos quadros do golpe atual já passaram
    preso_ate, sempre, vantagem = -1, True, None
    while True:
        if golpe == g["preparo"]:  # primeiro quadro ativo: acerta uma vez por golpe
            sempre = sempre and (acertos == 0 or t <= preso_ate)
            acertos, vida, preso_ate = acertos + 1, vida - g["dano"], t + g["atordoa"]
            if vida <= 1e-9 and vantagem is not None:
                return acertos, t, vantagem, sempre and acertos > 1
        golpe, t = golpe + 1, t + 1
        if golpe == g["preparo"] + g["ativo"] + g["recuperacao"]:
            golpe, vantagem = 0, preso_ate + 1 - t  # quadros que o atacante fica livre antes do alvo


def testar():
    falhas = {}

    def certo(ok, mensagem):
        if not ok:
            falhas.setdefault(mensagem.split(":")[0], mensagem)  # um exemplo de cada falha basta

    base = "nome,dano,preparo,ativo,recuperacao,atordoa\n"
    r = analisar(ler(base + "leve,10,6,3,12,14\npesado,30,20,4,26,30\nmedio,18,12,3,18,20\n"), 100, 0)
    certo([x["acertos"] for x in r] == [10, 4, 6], "acertos para matar")
    certo(dano_final(100, 100) == 50 and dano_final(50, 0) == 50, "armadura de 100 deveria cortar o dano pela metade")
    certo(abs(dano_final(10, 20) / dano_final(10, 0) - 1 / 1.2) < 1e-9 and dano_final(1, 900) > 0, "armadura não vale o mesmo em vida efetiva")
    for preparo in (4, 6, 20):
        for ativo in (1, 3, 5):
            for atordoa in range(0, 60):
                g = dict(nome="g", dano=7, preparo=preparo, ativo=ativo, recuperacao=12, atordoa=atordoa)
                s, (acertos, quadro, vantagem, preso) = analisar([g], 100, 0)[0], lutar(g, 100)
                certo((s["acertos"], round(s["tempo"] * 60)) == (acertos, quadro), f"tempo para matar diferente da luta quadro a quadro: {g}")
                certo(s["vantagem"] == vantagem, f"vantagem em quadros diferente da luta: {s['vantagem']} contra {vantagem} em {g}")
                certo(any("para sempre" in a for a in s["avisos"]) == preso, f"prisão infinita diferente da luta: {s['avisos']} em {g}")
                certo(abs(s["dps"] - 7 * 60 / (preparo + ativo + 12)) < 1e-9, "dano por segundo errado")
    # Armadura de 20 é o mesmo que ter 20% a mais de vida: a luta contra 120 de vida confere a conta inteira.
    for armadura in (20, 100):
        for x in r:
            s, (acertos, quadro, _, _) = analisar([x["golpe"]], 100, armadura)[0], lutar(x["golpe"], 100 + armadura)
            certo((s["acertos"], round(s["tempo"] * 60)) == (acertos, quadro) and abs(s["dps"] * (100 + armadura) / 100 - x["dps"]) < 1e-9,
                  f"a armadura não entrou na conta: {s['nome']} com armadura {armadura} deu {s['acertos']} acertos em {s['tempo']:.2f} s, e a luta deu {acertos} em {quadro / 60:.2f} s")
    with tempfile.TemporaryDirectory() as pasta, contextlib.redirect_stdout(io.StringIO()) as tela:
        arquivo = Path(pasta) / "golpes.csv"
        arquivo.write_text(base + "leve,10,6,3,12,14\n", encoding="utf-8")
        main([str(arquivo), "--vida", "50", "--armadura", "20"])  # 60 de vida efetiva: 6 acertos
    certo(tela.getvalue().splitlines()[-1].split()[:4] == ["leve", "8.3", "6", "1.85s"], f"o comando não usou --vida ou --armadura: {tela.getvalue().splitlines()[-1]}")
    for dano, preparo, avisa in ((50, 14, True), (50, 15, False), (49, 14, False)):  # menos de 15 quadros de preparo e até 2 acertos para matar 100 de vida
        certo(any("sem dar tempo" in a for a in analisar(ler(base + f"x,{dano},{preparo},3,10,5\n"), 100, 0)[0]["avisos"]) == avisa, f"aviso de golpe sem reação errado com dano {dano} e preparo {preparo}")
    certo("para sempre" in analisar(ler(base + "x,5,4,2,6,20\n"), 100, 0)[0]["avisos"][0], "prisão infinita passou sem aviso")
    certo(not any(x["avisos"] for x in r), f"avisou em tabela sem problema: {r}")
    # Domínio, golpe a golpe: avisos(tabela)[nome] junta os avisos de cada um.
    avisos = lambda linhas, cab=base: {x["nome"]: " / ".join(x["avisos"]) for x in analisar(ler(cab + linhas), 100, 0)}
    certo("dominante" in avisos("a,20,4,2,8,5\nb,10,9,2,20,5\nc,15,12,2,20,5\n")["a"], "golpe melhor em tudo passou sem aviso")
    # As folgas, dos dois lados do limite. Com o mesmo dano e o mesmo tempo total, só o preparo ou a vantagem mudam.
    for rapidez, avisa in ((3, True), (4, False)):
        certo(("nunca" in avisos(f"a,10,9,3,12,14\nb,10,{9 - rapidez},3,{14 + rapidez},14\n")["b"]) == avisa, f"ser {rapidez} quadros mais rápido")
    for a_mais, avisa in ((3, True), (4, False)):
        certo(("nunca" in avisos(f"a,10,6,3,12,14\nb,9,6,3,12,{14 + a_mais}\n")["b"]) == avisa, f"vantagem de {a_mais} quadros a mais")
    for dps, avisa in ((1.4, False), (1.6, True)):
        certo(("nunca" in avisos(f"a,{10 * dps},6,3,12,14\nb,10,6,3,12,30\n")["b"]) == avisa, f"com {dps} vez o DPS do golpe que abre o combo")
    for dano, avisa in ((11.4, True), (11.6, False)):  # b tira 14% ou 16% a mais no primeiro acerto, e menos por segundo
        certo(("nunca" in avisos(f"a,10,6,3,12,14\nb,{dano},6,3,20,14\n")["b"]) == avisa, f"tirar {dano} em vez de 10 em uma brecha")
    for preparo, avisa in ((175, False), (185, True)):  # o carregado só ganha do leve em brecha mais longa que o preparo dele, e a tabela olha até 3 s, ou 180 quadros
        certo(("nunca" in avisos(f"leve,10,6,3,12,14\ncarregado,110,{preparo},3,60,14\n")["carregado"]) == avisa, f"brecha de até 3 s: golpe com {preparo} quadros de preparo")
    certo("dominante" not in " ".join(avisos("a,20,4,2,8,5\nb,10,9,2,20,5\n").values()), "com dois golpes não há dominante")
    # corte tem 86 de DPS contra 36, 12 e 6; toque é inútil e só 1 quadro mais rápido.
    corte = "corte,30,6,3,12,5\npesado,30,20,4,26,30\nmedio,8,12,3,25,10\ntoque,1,5,2,3,5\n"
    certo("dominante" in avisos(corte)["corte"], "golpe dominante passou sem aviso porque outro golpe era 1 quadro mais rápido")
    certo(all("nunca vale a pena: corte" in avisos(corte)[n] for n in ("pesado", "medio", "toque")), f"faltou dizer que o corte cobre os outros: {avisos(corte)}")
    # Com 1 ponto a mais, o pesado só ganha nas brechas de 20 a 23 quadros. Com 36, tira 20% a mais ali, e isso já é motivo.
    quase = "corte,30,6,3,12,5\npesado,31,20,4,26,30\nmedio,8,12,3,25,10\n"
    certo("dominante" in avisos(quase)["corte"] and "nunca" in avisos(quase)["pesado"], "golpe dominante calado porque outro tira 1 ponto a mais em uma brecha curta")
    certo(not avisos(quase.replace("31", "36"))["pesado"], "o pesado tira 20% a mais em uma brecha curta")
    # Quem tem um motivo não leva aviso: alcance, dano em uma brecha curta ou vantagem para continuar o combo.
    com_alcance = "nome,dano,preparo,ativo,recuperacao,atordoa,alcance\n"
    certo("nunca" in avisos("leve,10,6,3,12,14,1\ninvestida,10,14,4,22,14,1\n", com_alcance)["investida"], "investida mais lenta, com o mesmo dano e alcance, deveria levar aviso")
    certo(not any(avisos("leve,10,6,3,12,14,1\ninvestida,10,14,4,22,14,4\n", com_alcance).values()), "a investida alcança mais longe")
    certo(not any(avisos("leve,10,6,3,12,14\npesado,40,20,4,56,30\n").values()), "o pesado tira mais em uma brecha curta")
    certo(not any(avisos("forte,14,6,3,18,10\nabre,12,6,3,15,20\n").values()), "o golpe que abre o combo tem motivo")
    certo(not any(avisos("um,10,6,3,12,14\ndois,10,7,3,11,14\n").values()), "golpes quase iguais não dominam um ao outro")
    for m in falhas.values():
        print(f"FALHOU: {m}", file=sys.stderr)
    print(f"{len(falhas)} falha(s)" if falhas else "ok")
    return 1 if falhas else 0


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("csv", nargs="?")
    p.add_argument("--vida", type=float, default=100)
    p.add_argument("--armadura", type=float, default=0)
    p.add_argument("--teste", action="store_true")
    a = p.parse_args(argv)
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
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
