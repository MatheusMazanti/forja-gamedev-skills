#!/usr/bin/env python3
"""Gera, a partir das skills, docs/CATALOGO.md e o README.md de cada plugin (o texto que o diretório de plugins mostra).

Uso:
  python3 scripts/gerar_catalogo.py              grava os arquivos
  python3 scripts/gerar_catalogo.py --conferir   falha se algum estiver desatualizado (usado no CI)
"""
import argparse
import json
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "scripts"))
from validar import SEM_ENGINE, ler_frontmatter, secoes  # noqa: E402
from trechos import ler_blocos, sem_codigo, textos  # noqa: E402

PROVA = {"demo": "demo", "godot": "Godot", "api": "só API", "unity": "C#", "unreal": "C++", "luau": "Luau", "script": "script", "fonte": "fonte", "conhecimento": "prática"}

ENGINES = {"Godot": ({"gdscript", "gdshader"}, r"\bGodot\b"), "Web": ({"js", "mjs", "ts", "glsl"}, r"three\.js|\bPhaser\b|\bVite\b|Web Audio|navegador"),
           "Unity": ({"csharp", "cs", "hlsl"}, r"\bUnity\b"), "Unreal": ({"cpp"}, r"\bUnreal\b")}
NIVEL = ["", "orientação", "código", "**compila**", "**executado**"]


def cobertura(pasta):
    """Quanto a skill traz para cada engine: {engine: 0 nada, 1 só orientação, 2 código não executado, 3 compila e a lógica passou, 4 código executado}."""
    nivel = dict.fromkeys(ENGINES, 0)
    for arq in textos(pasta):
        for h2, titulo, texto in secoes(ler_frontmatter(arq.read_text(encoding="utf-8"))[1]):
            prosa = titulo + " " + sem_codigo(texto)
            for nome, (linguas, citada) in ENGINES.items():
                if h2 not in SEM_ENGINE and (re.search(citada, prosa) or arq.stem == nome.lower()):
                    nivel[nome] = max(nivel[nome], 1)
                for b in ler_blocos(texto):
                    do_godot = b.lingua == "csharp" and (pasta / "demo/godot-csharp").is_dir()
                    if nome == "Godot" if do_godot else b.lingua in linguas:
                        roda = b.origem and "api.gd" not in b.origem
                        compila = b.origem.startswith(("demo/unity/", "demo/unreal/"))
                        nivel[nome] = max(nivel[nome], 3 if compila else 4 if roda and nome in ("Godot", "Web") else 2)
    return nivel


def gerar():
    mercado = json.loads((RAIZ / ".claude-plugin/marketplace.json").read_text(encoding="utf-8"))
    corpo, total, reels, provadas, por_engine = [], 0, 0, 0, []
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
            por_engine.append((d.name, cobertura(d)))
            reels += m["forja-origem"] == "reel"
            provadas += any(v in ("demo", "godot", "script") for v in provas)
            corpo.append(f"| [`{d.name}`](../{(d / 'SKILL.md').relative_to(RAIZ).as_posix()}) | {fm['description'].split('. ')[0]}. | {origem} | {', '.join(PROVA[v] for v in provas)} |")
        corpo.append("")
    topo = ["# Catálogo", "", "Arquivo gerado por `scripts/gerar_catalogo.py`. Não edite à mão.", "",
            f"{total} skills: {reels} vieram dos vídeos e {total - reels} completam a biblioteca. {provadas} têm código executado nos testes.", "",
            "**Prova** diz de onde vem a confiança: *demo* renderiza antes e depois; *Godot* mede o efeito em teste no Godot 4.8; *só API* confere que as propriedades existem no Godot 4.8, sem medir o efeito; *C#* compila contra assinaturas da Unity e tem a lógica testada, sem rodar no editor; *script* tem autoteste; *fonte* foi conferida no código ou repositório oficial; *prática* é conselho da área, sem prova executável.", ""]
    com = [(n, c) for n, c in por_engine if max(c.values()) >= 2]
    sem = [n for n, c in por_engine if max(c.values()) < 2]
    conta = " · ".join(f"{e}: {sum(c[e] == 4 for _, c in com)} executado, {sum(c[e] == 3 for _, c in com)} compila, {sum(c[e] == 2 for _, c in com)} código, {sum(c[e] == 1 for _, c in com)} orientação" for e in ENGINES)
    engines = ["## Cobertura por engine", "", "Calculada a partir dos blocos de código de cada skill:", "",
               "- **executado**: o código rodou nos testes do repositório;",
               "- **compila**: compila contra assinaturas da engine e a lógica foi testada; não rodou no editor;",
               "- código: está escrito, e não foi executado aqui;", "- orientação: diz o que fazer na engine, sem código;", "- vazio: nada sobre ela.", "",
               conta + ".", "", "| Skill | " + " | ".join(ENGINES) + " |", "|---|" + "---|" * len(ENGINES),
               *(f"| `{n}` | " + " | ".join(NIVEL[c[e]] for e in ENGINES) + " |" for n, c in com), "",
               "Sem bloco de código de engine (método, design, ferramentas e fluxos de trabalho): " + ", ".join(f"`{n}`" for n in sem) + ".", ""]
    return "\n".join(topo + corpo + engines)


def gerar_leiames():
    """{caminho: texto} do README de cada plugin. O resumo em inglês e os pedidos de exemplo vêm de docs/vitrine.json."""
    mercado = json.loads((RAIZ / ".claude-plugin/marketplace.json").read_text(encoding="utf-8"))
    vitrine = json.loads((RAIZ / "docs/vitrine.json").read_text(encoding="utf-8"))
    saida = {}
    for p in mercado["plugins"]:
        base, v = RAIZ / p["source"], vitrine[p["name"]]
        linhas = [f"# {p['name']}", "", p["description"], "", f"*In English:* {v['en']} The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.", "",
                  "## Peça assim", "", *(f"- \"{x}\"" for x in v["pedidos"]), "", "O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.", ""]
        skills = sorted((base / "skills").iterdir()) if (base / "skills").is_dir() else []
        if skills:
            linhas += ["## Skills", "", "| Skill | O que faz |", "|---|---|"]
            linhas += [f"| [`{d.name}`](skills/{d.name}/SKILL.md) | {ler_frontmatter((d / 'SKILL.md').read_text(encoding='utf-8'))[0]['description'].split('. ')[0]}. |" for d in skills] + [""]
        else:
            linhas += ["Este plugin não tem skills próprias: ele instala os outros plugins da Forja.", ""]
        linhas += ["## O que este plugin roda", "",
                   "São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.", "",
                   "## Instalar", "", "```text", "/plugin marketplace add MatheusMazanti/forja-gamedev-skills", f"/plugin install {p['name']}@forja", "```", "",
                   "Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).", ""]
        saida[base / "README.md"] = "\n".join(linhas)
    return saida


def main():
    ap = argparse.ArgumentParser(description="Gera docs/CATALOGO.md e o README.md de cada plugin.")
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
        velhos = [a.relative_to(RAIZ).as_posix() for a, texto in gerar_leiames().items() if not a.exists() or a.read_text(encoding="utf-8") != texto]
        if velhos:
            print(f"desatualizado: {', '.join(velhos)}. Rode python3 scripts/gerar_catalogo.py")
            return 1
        print("catálogo e README dos plugins em dia")
        return 0
    destino.write_text(novo, encoding="utf-8")
    leiames = gerar_leiames()
    for arq, texto in leiames.items():
        arq.write_text(texto, encoding="utf-8")
    print(f"gravados {destino.relative_to(RAIZ)} e o README de {len(leiames)} plugins")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
