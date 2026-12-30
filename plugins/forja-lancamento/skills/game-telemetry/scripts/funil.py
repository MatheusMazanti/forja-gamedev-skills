#!/usr/bin/env python3
"""Lê eventos do jogo e mostra onde as pessoas param e onde morrem.

Uso:
  python3 funil.py eventos.jsonl --etapas inicio,fase_1,fase_2,chefe,fim [--versao 0.4.1]
  python3 funil.py --teste

eventos.jsonl, uma linha por evento:
  {"sessao":"ab12","t":13.2,"evento":"etapa","nome":"fase_1","versao":"0.4.1"}
  {"sessao":"ab12","t":40.0,"evento":"morte","nome":"espinho","x":120,"y":40,"versao":"0.4.1"}

Versões diferentes nunca são somadas: sem --versao, sai um funil para cada uma.
"""
import argparse
import contextlib
import io
import json
import re
import sys
import tempfile
from collections import Counter, defaultdict
from pathlib import Path


SEM_VERSAO = "sem versão"


def ler(linhas):
    """Devolve ({versão: {sessão: [(t, evento, nome)]}}, quantas linhas não deu para ler)."""
    versoes, ruins = defaultdict(lambda: defaultdict(list)), 0
    for l in linhas:
        try:
            e = json.loads(l)
            sessao, evento = e["sessao"], (float(e["t"]), e["evento"], e.get("nome", ""))
            versoes[str(e.get("versao") or SEM_VERSAO)][sessao].append(evento)
        except (AttributeError, KeyError, TypeError, ValueError):
            ruins += bool(l.strip())
    # 0.10 vem depois de 0.9
    return dict(sorted(versoes.items(), key=lambda v: ([int(n) for n in re.findall(r"\d+", v[0])], v[0]))), ruins


def analisar(sess, etapas):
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
    return dict(sessoes=len(sess), chegou=chegou, tempo=med, mortes=mortes, parou=parou)


def pior_etapa(r, etapas):
    perdas = [(1 - r["chegou"][b] / r["chegou"][a], a, b) for a, b in zip(etapas, etapas[1:]) if r["chegou"][a]]
    return max(perdas) if perdas else None


def mostrar(r, etapas):
    base = r["chegou"][etapas[0]] or 1
    for e in etapas:
        n = r["chegou"][e]
        print(f"{e:16}{n:6d} {n / base:6.0%} {'#' * round(30 * n / base):30}" + (f" {r['tempo'][e]:.0f} s até a próxima" if e in r["tempo"] else ""))
    if (x := pior_etapa(r, etapas)):
        print(f"! maior perda: {x[1]} -> {x[2]}, {x[0]:.0%} desistem")
    if r["mortes"]:
        print("mortes:", ", ".join(f"{k} {v}" for k, v in r["mortes"].most_common(5)))
    if r["sessoes"] < 30:
        print("! menos de 30 sessões: trate como pista, não como prova")


def testar():
    def sessoes(prefixo, versao, total, f1, fim):
        ls = []
        for i in range(total):
            ev = [dict(t=0, evento="etapa", nome="inicio")]
            if i < f1:
                ev.append(dict(t=60, evento="etapa", nome="f1"))
            if i < fim:
                ev += [dict(t=100, evento="morte", nome="serra"), dict(t=200, evento="etapa", nome="fim")]
            ls += [json.dumps(dict(e, sessao=f"{prefixo}{i}", **({"versao": versao} if versao else {}))) for e in ev]
        return ls

    etapas = ["inicio", "f1", "fim"]
    v, ruins = ler([*sessoes("a", "0.4.1", 100, 90, 40), "lixo", "[1]", ""])
    r = analisar(next(iter(v.values())), etapas)
    assert ruins == 2 and r["sessoes"] == 100 and r["chegou"]["f1"] == 90 and r["parou"]["f1"] == 50, r
    assert r["tempo"]["f1"] == 140, f"não disse o tempo entre as etapas: {r['tempo']}"
    assert pior_etapa(r, etapas)[1:] == ("f1", "fim"), f"não apontou a maior perda: {pior_etapa(r, etapas)}"
    assert r["mortes"]["serra"] == 40, f"não listou as causas de morte: {r['mortes']}"

    with tempfile.TemporaryDirectory() as d:
        arq = Path(d) / "e.jsonl"
        arq.write_text("\n".join([*sessoes("n", "0.10.0", 50, 50, 50), *sessoes("a", "0.9.0", 100, 20, 0), *sessoes("s", None, 5, 5, 5)]), encoding="utf-8")

        def saida(*op):
            with contextlib.redirect_stdout(io.StringIO()) as s:
                codigo = main([str(arq), "--etapas", ",".join(etapas), *op])
            return codigo, s.getvalue()

        codigo, tudo = saida()
        titulos = [l for l in tudo.splitlines() if l.startswith("versão") or l.startswith(SEM_VERSAO)]
        assert titulos == ["sem versão: 5 sessões", "versão 0.9.0: 100 sessões", "versão 0.10.0: 50 sessões"], f"versões diferentes foram somadas: {titulos}"
        assert "155 sessões" not in tudo and "f1                  20    20%" in tudo and codigo == 0, tudo
        velha, nova = tudo.split("versão 0.9.0")[1].split("versão 0.10.0")
        assert "! maior perda: f1 -> fim, 100% desistem" in velha, f"não apontou a maior perda: {velha}"
        assert "60 s até a próxima" in nova and "140 s até a próxima" in nova, f"não disse o tempo entre as etapas: {nova}"
        assert "mortes: serra 50" in nova and "mortes" not in velha, f"não listou as causas de morte: {nova}"
        assert tudo.count("menos de 30 sessões") == 1 and "menos de 30" in tudo.split("versão 0.9.0")[0], "o aviso de poucas sessões caiu na versão errada"
        arq.write_text(arq.read_text(encoding="utf-8") + "\nlixo\n", encoding="utf-8")
        assert saida()[1].startswith("1 linhas ignoradas"), "linha estragada sumiu sem aviso"
        codigo, uma = saida("--versao", "0.10.0")
        assert "50 sessões" in uma and "0.9.0" not in uma and codigo == 0, "--versao não filtrou"
        assert saida("--versao", "1.0")[0] == 1, "versão que não existe deveria sair com erro"
    print("ok")


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivo", nargs="?")
    p.add_argument("--etapas", default="")
    p.add_argument("--versao", help="analisa só esta versão do jogo")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args(argv)
    if a.teste:
        return testar()
    et = [e for e in a.etapas.split(",") if e]
    if not a.arquivo or len(et) < 2:
        p.error("informe o arquivo e --etapas com pelo menos duas etapas")
    versoes, ruins = ler(Path(a.arquivo).read_text(encoding="utf-8").splitlines())
    if ruins:
        print(f"{ruins} linhas ignoradas")
    if a.versao and a.versao not in versoes:
        print(f"nenhum evento da versão {a.versao}; o arquivo tem: {', '.join(versoes) or 'nada'}")
        return 1
    for v in [a.versao] if a.versao else versoes:
        r = analisar(versoes[v], et)
        print(f"{'' if v == SEM_VERSAO else 'versão '}{v}: {r['sessoes']} sessões")
        mostrar(r, et)
        print()
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
