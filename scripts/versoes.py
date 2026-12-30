#!/usr/bin/env python3
"""Diz o que envelheceu: ferramenta fixada em versão antiga e página oficial lida há muito tempo. Só avisa, não reprova.

Uso:
  python3 scripts/versoes.py            compara com o npm e com o GitHub (precisa de internet)
  python3 scripts/versoes.py --teste    autoteste, sem internet
"""
import argparse
import datetime
import json
import re
import sys
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "scripts"))
from validar import ler_data  # noqa: E402
PRAZO = 180  # dias; ponto de partida, porque loja e engine mudam algumas vezes por ano
LIDA = re.compile(r"\b(?:abert|lid|conferid|consultad)[oa]s?\b[^.\n]{0,60}?\bem (\d\d/\d\d/\d{4})", re.I)


def pegar(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "forja-versoes"}), timeout=25) as r:
        return json.load(r)


def fixadas():
    """{nome: (versão usada aqui, endereço que responde a mais nova, campo da resposta)}"""
    pacote = json.loads((RAIZ / "bancada/package.json").read_text(encoding="utf-8"))
    ci = (RAIZ / ".github/workflows/ci.yml").read_text(encoding="utf-8")
    v = {n: (x, f"https://registry.npmjs.org/{n}/latest", "version") for n, x in {**pacote["dependencies"], **pacote["devDependencies"]}.items()}
    v["Godot"] = (re.search(r"GODOT_VERSAO: (\S+)", ci).group(1), "https://api.github.com/repos/godotengine/godot/releases/latest", "tag_name")
    for nome, repo, regra in (("Luau", "luau-lang/luau", r"luau/releases/download/([\d.]+)/luau"), ("Rojo", "rojo-rbx/rojo", r"rojo/releases/download/(v[\d.]+)/"), ("luau-lsp", "JohnnyMorganz/luau-lsp", r"luau-lsp/releases/download/([\d.]+)/")):
        v[nome] = (re.search(regra, ci).group(1), f"https://api.github.com/repos/{repo}/releases/latest", "tag_name")
    return v


def vencidas(textos, hoje):
    """Arquivos cuja leitura mais antiga de uma página oficial passou do prazo."""
    saida = []
    for nome, texto in textos:
        datas = [x for x in map(ler_data, LIDA.findall(texto)) if x]
        if datas and (hoje - min(datas)).days > PRAZO:
            saida.append((nome, min(datas)))
    return saida


def testar():
    hoje = datetime.date(2027, 7, 1)
    velho, novo = "Páginas abertas em 29/12/2026.", "Manual da 6.0, aberto em 02/06/2027."
    assert [n for n, _ in vencidas([("a", velho), ("b", novo), ("c", "sem data")], hoje)] == ["a"], "página lida há mais de 180 dias não foi avisada"
    assert "three" in fixadas() and "Godot" in fixadas(), "não achei as versões fixadas"
    print("ok")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--teste", action="store_true", help="autoteste, sem internet")
    if ap.parse_args().teste:
        return testar()
    for nome, (aqui, url, campo) in fixadas().items():
        try:
            nova = pegar(url)[campo]
        except Exception as e:  # a falta de rede não pode derrubar o resto do relatório
            print(f"AVISO {nome}: não consegui consultar ({type(e).__name__})")
            continue
        print(f"{'ok   ' if nova == aqui else 'AVISO'} {nome}: aqui {aqui}, a mais nova é {nova}")
    textos = [(a.relative_to(RAIZ).as_posix(), a.read_text(encoding="utf-8")) for a in sorted((RAIZ / "plugins").rglob("*.md"))]
    for nome, data in vencidas(textos, datetime.date.today()):
        print(f"AVISO {nome}: página oficial lida em {data:%d/%m/%Y}; confira de novo")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
