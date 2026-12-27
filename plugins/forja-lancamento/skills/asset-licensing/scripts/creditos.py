#!/usr/bin/env python3
"""Confere a origem de cada asset e gera os créditos do jogo.

Uso:
  python3 creditos.py assets/ --registro assets.csv [--saida CREDITOS.md]
  python3 creditos.py --teste

assets.csv: arquivo,autor,licenca,origem,ia
  arquivo aceita padrão (sons/*.wav). licenca: propria, CC0, CC-BY-4.0, MIT, OFL, comprada... ia: sim ou nao
"""
import argparse
import csv
import fnmatch
import sys
import tempfile
from pathlib import Path

ASSETS = {".png", ".jpg", ".jpeg", ".webp", ".wav", ".ogg", ".mp3", ".m4a", ".glb", ".gltf", ".fbx", ".ttf", ".otf", ".woff2", ".hdr", ".exr", ".ktx2", ".mp4"}
PROIBIDAS = {"NC": "não permite uso comercial", "ND": "não permite modificar"}


def conferir(pasta, registro):
    linhas = list(csv.DictReader(open(registro, encoding="utf-8")))
    arqs = [f.relative_to(pasta).as_posix() for f in sorted(Path(pasta).rglob("*")) if f.suffix.lower() in ASSETS]
    erros, usados, creditos, ia = [], set(), {}, []
    for a in arqs:
        i = next((k for k, l in enumerate(linhas) if fnmatch.fnmatch(a, l["arquivo"].strip())), None)
        if i is None:
            erros.append(f"{a}: sem registro de origem")
            continue
        usados.add(i)
    for i, l in enumerate(linhas):
        nome, lic = l["arquivo"].strip(), l["licenca"].strip()
        if i not in usados:
            erros.append(f"{nome}: registrado, mas não existe na pasta")
            continue
        if not lic or lic.lower() in ("?", "desconhecida", "google", "internet"):
            erros.append(f"{nome}: licença desconhecida; troque o asset")
            continue
        for sigla, motivo in PROIBIDAS.items():
            if sigla in lic.upper().split("-"):
                erros.append(f"{nome}: {lic} {motivo}")
        if "-SA" in lic.upper():
            erros.append(f"{nome}: {lic} exige que derivados usem a mesma licença; confirme antes de usar")
        if "BY" in lic.upper().split("-") and not (l["autor"].strip() and l["origem"].strip()):
            erros.append(f"{nome}: {lic} exige autor e link")
        if l.get("ia", "").strip().lower() == "sim":
            ia.append(nome)
        if lic.lower() != "propria":
            creditos.setdefault((l["autor"].strip() or "Autor não informado", lic), []).append((nome, l["origem"].strip()))
    return erros, creditos, ia


def texto(creditos, ia):
    t = ["# Créditos", ""]
    for (autor, lic), itens in sorted(creditos.items()):
        t.append(f"- **{autor}** ({lic}): " + ", ".join(f"`{n}`" + (f" ({o})" if o else "") for n, o in itens))
    if ia:
        t += ["", "## Conteúdo com IA generativa", "", "Declare na loja: " + ", ".join(f"`{n}`" for n in ia) + "."]
    return "\n".join(t) + "\n"


def testar():
    with tempfile.TemporaryDirectory() as d:
        d = Path(d)
        (d / "a" / "sons").mkdir(parents=True)
        for n in ("heroi.png", "sons/tiro.wav", "sons/pulo.wav", "fonte.ttf"):
            (d / "a" / n).write_bytes(b"x")
        reg = d / "r.csv"
        cab = "arquivo,autor,licenca,origem,ia\n"
        reg.write_text(cab + "heroi.png,Ana,propria,,sim\nsons/*.wav,Kenney,CC0,https://kenney.nl,nao\nfonte.ttf,Zé,CC-BY-4.0,https://x.y,nao\n", encoding="utf-8")
        e, c, ia = conferir(d / "a", reg)
        assert not e and ia == ["heroi.png"] and "Kenney" in texto(c, ia) and "Ana" not in texto(c, ia), e
        for troca, esperado in [(("CC-BY-4.0", "CC-BY-NC-4.0"), "comercial"), (("CC-BY-4.0", "?"), "desconhecida"), (("Zé,", ","), "autor e link"), (("fonte.ttf", "outra.ttf"), "sem registro")]:
            reg2 = d / "r2.csv"
            reg2.write_text(reg.read_text(encoding="utf-8").replace(*troca), encoding="utf-8")
            assert any(esperado in x for x in conferir(d / "a", reg2)[0]), esperado
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("pasta", nargs="?")
    p.add_argument("--registro", default="assets.csv")
    p.add_argument("--saida")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    if not a.pasta:
        p.error("informe a pasta de assets")
    erros, creditos, ia = conferir(a.pasta, a.registro)
    for e in erros:
        print("ERRO ", e)
    if a.saida and not erros:
        Path(a.saida).write_text(texto(creditos, ia), encoding="utf-8")
        print(f"créditos em {a.saida}")
    print(f"{len(erros)} erro(s), {len(ia)} item(ns) com IA")
    return 1 if erros else 0


if __name__ == "__main__":
    sys.exit(main())
