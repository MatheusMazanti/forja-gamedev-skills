#!/usr/bin/env python3
"""Gera docs/CATALOGO.md a partir das skills.

Uso:
  python3 scripts/gerar_catalogo.py              grava o arquivo
  python3 scripts/gerar_catalogo.py --conferir   falha se o arquivo estiver desatualizado (usado no CI)
"""
import argparse
import json
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "scripts"))
from validar import ler_frontmatter  # noqa: E402

PROVA = {"demo": "demo", "godot": "Godot", "api": "só API", "script": "script", "fonte": "fonte", "conhecimento": "prática"}


def gerar():
    mercado = json.loads((RAIZ / ".claude-plugin/marketplace.json").read_text(encoding="utf-8"))
    corpo, total, reels, provadas = [], 0, 0, 0
    for p in mercado["plugins"]:
        base = RAIZ / p["source"] / "skills"
        if not base.is_dir():
            continue
        corpo += [f"## {p['name']}", "", p["description"], "", "| Skill | O que faz | Origem | Prova |", "|---|---|---|---|"]
        for d in sorted(base.iterdir()):
            fm, _ = ler_frontmatter((d / "SKILL.md").read_text(encoding="utf-8"))
            m = fm["metadata"]
            provas = [v.strip() for v in m["forja-verificacao"].split(",")]
            origem = "vídeo: " + m["forja-fontes"] if m["forja-origem"] == "reel" else "complementar"
            total += 1
            reels += m["forja-origem"] == "reel"
            provadas += any(v in ("demo", "godot", "script") for v in provas)
            corpo.append(f"| [`{d.name}`](../{(d / 'SKILL.md').relative_to(RAIZ).as_posix()}) | {fm['description'].split('. ')[0]}. | {origem} | {', '.join(PROVA[v] for v in provas)} |")
        corpo.append("")
    topo = ["# Catálogo", "", "Arquivo gerado por `scripts/gerar_catalogo.py`. Não edite à mão.", "",
            f"{total} skills: {reels} vieram dos vídeos e {total - reels} completam a biblioteca. {provadas} têm código executado nos testes.", "",
            "**Prova** diz de onde vem a confiança: *demo* renderiza antes e depois; *Godot* mede o efeito em teste no Godot 4.8; *só API* confere que as propriedades existem no Godot 4.8, sem medir o efeito; *script* tem autoteste; *fonte* foi conferida no código ou repositório oficial; *prática* é conselho da área, sem prova executável.", ""]
    return "\n".join(topo + corpo)


def main():
    ap = argparse.ArgumentParser(description="Gera docs/CATALOGO.md a partir das skills.")
    ap.add_argument("--conferir", action="store_true", help="falha se o arquivo estiver desatualizado, sem gravar")
    op = ap.parse_args()
    destino, novo = RAIZ / "docs/CATALOGO.md", gerar()
    if op.conferir:
        if not destino.exists() or destino.read_text(encoding="utf-8") != novo:
            print("docs/CATALOGO.md desatualizado: rode python3 scripts/gerar_catalogo.py")
            return 1
        numeros = re.search(r"(\d+) skills: .*?(\d+) têm código executado", novo, re.S).groups()
        leiame = (RAIZ / "README.md").read_text(encoding="utf-8")
        if not re.search(rf"\*\*{numeros[0]} skills em \d+ plugins\*\*\. {numeros[1]} têm código executado", leiame):
            print(f"README.md desatualizado: são {numeros[0]} skills, e {numeros[1]} têm código executado")
            return 1
        print("catálogo em dia")
        return 0
    destino.write_text(novo, encoding="utf-8")
    print(f"gravado {destino.relative_to(RAIZ)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
