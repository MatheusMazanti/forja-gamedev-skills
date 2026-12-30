#!/usr/bin/env python3
"""Valida a estrutura da biblioteca: skills, plugins, marketplace e links.

Uso: python3 scripts/validar.py            (só biblioteca padrão, sem dependências)
"""
import json
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
ORIGENS = {"reel", "complementar"}
VERIFICACOES = {"demo", "script", "godot", "fonte", "conhecimento"}
FONTES = {"turbo", "lag", "hover", "rally", "cinco-ferramentas", "sculta", "talos"}
SECOES = ["Quando usar", "Peça assim", "Como fazer", "Verifique", "Armadilhas", "Skills vizinhas"]
MAX_LINHAS = 260
MAX_DESC = 500
MIN_DESC = 120

erros: list[str] = []


def erro(onde, msg):
    erros.append(f"{onde}: {msg}")


def ler_frontmatter(texto):
    """Lê o subconjunto de YAML que a biblioteca usa: chave: valor e um mapa 'metadata'."""
    m = re.match(r"\A---\n(.*?)\n---\n", texto, re.S)
    if not m:
        return None, texto
    dados, mapa = {}, None
    for linha in m.group(1).split("\n"):
        if not linha.strip():
            continue
        filho = re.match(r"^  ([\w-]+):\s*(.*)$", linha)
        topo = re.match(r"^([\w-]+):\s*(.*)$", linha)
        if filho and mapa is not None:
            mapa[filho.group(1)] = filho.group(2).strip().strip('"')
        elif topo:
            chave, valor = topo.group(1), topo.group(2).strip()
            if valor == "":
                mapa = dados[chave] = {}
            else:
                mapa = None
                # Dois-pontos seguido de espaço quebra um valor YAML sem aspas.
                if not valor.startswith('"') and re.search(r":\s", valor):
                    erro("frontmatter", f"'{chave}' tem ': ' sem aspas, o que é YAML inválido")
                dados[chave] = valor.strip('"')
        else:
            erro("frontmatter", f"linha não entendida: {linha!r}")
    return dados, texto[m.end():]


def lista(valor):
    return [x.strip() for x in valor.split(",") if x.strip()]


def skills():
    return sorted((RAIZ / "plugins").glob("*/skills/*/SKILL.md"))


def sem_codigo(corpo):
    return re.sub(r"```.*?```", "", corpo, flags=re.S)


def validar_skill(arq, nomes):
    onde = arq.parent.relative_to(RAIZ)
    texto = arq.read_text(encoding="utf-8")
    antes = len(erros)
    fm, corpo = ler_frontmatter(texto)
    for i in range(antes, len(erros)):
        erros[i] = f"{onde}: {erros[i]}"
    if fm is None:
        return erro(onde, "sem frontmatter")
    nome = fm.get("name", "")
    if nome != arq.parent.name:
        erro(onde, f"name '{nome}' difere da pasta")
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", nome) or len(nome) > 64:
        erro(onde, "name fora do formato kebab-case de até 64 caracteres")
    desc = fm.get("description", "")
    if not MIN_DESC <= len(desc) <= MAX_DESC:
        erro(onde, f"description com {len(desc)} caracteres (esperado {MIN_DESC} a {MAX_DESC})")
    if "Use " not in desc:
        erro(onde, "description não diz quando usar ('Use quando...')")
    meta = fm.get("metadata", {})
    if meta.get("forja-origem") not in ORIGENS:
        erro(onde, f"forja-origem precisa ser um de {sorted(ORIGENS)}")
    fontes = lista(meta.get("forja-fontes", ""))
    if meta.get("forja-origem") == "reel" and not fontes:
        erro(onde, "skill de reel precisa de forja-fontes")
    for f in fontes:
        if f not in FONTES:
            erro(onde, f"fonte desconhecida: {f}")
    verif = lista(meta.get("forja-verificacao", ""))
    if not verif or any(v not in VERIFICACOES for v in verif):
        erro(onde, f"forja-verificacao precisa usar {sorted(VERIFICACOES)}")
    d = arq.parent
    provas = {
        "demo": (d / "demo" / "demo.js").exists(),
        "godot": (d / "demo" / "teste.gd").exists() or (d / "demo" / "teste_render.gd").exists(),
        "script": any((d / "scripts").glob("*.py")) or any((d / "scripts").glob("*.mjs")),
    }
    for tipo, existe in provas.items():
        if existe != (tipo in verif):
            erro(onde, f"forja-verificacao e arquivos discordam sobre '{tipo}'")
    if "demo" in verif and not (d / "demo" / "antes-depois.jpg").exists():
        erro(onde, "falta demo/antes-depois.jpg (rode visual.mjs com --gravar)")
    n = texto.count("\n")
    if n > MAX_LINHAS:
        erro(onde, f"{n} linhas (máximo {MAX_LINHAS}); mova detalhe para references/")
    prosa = sem_codigo(corpo)
    titulos = re.findall(r"^## (.+)$", prosa, re.M)
    faltam = [s for s in SECOES if s not in titulos]
    if faltam:
        erro(onde, f"seções ausentes: {', '.join(faltam)}")
    if [t for t in titulos if t in SECOES] != [s for s in SECOES if s in titulos]:
        erro(onde, "seções obrigatórias fora de ordem")
    for alvo in re.findall(r"\]\((?!https?:|#|mailto:)([^)#\s]+)", prosa):
        if not (d / alvo).exists():
            erro(onde, f"link quebrado: {alvo}")
    # Arquivos de references/ e scripts/ só servem se a skill mandar o agente abri-los.
    for sub in ("references", "scripts", "assets"):
        for f in (d / sub).glob("*") if (d / sub).exists() else []:
            if f.is_file() and f.name not in corpo:
                erro(onde, f"{sub}/{f.name} não é citado no SKILL.md")
    vizinhas = prosa.split("## Skills vizinhas")[-1] if "Skills vizinhas" in titulos else ""
    nao_e = re.search(r"\*\*Não é esta skill:\*\*(.*?)(?:\n\n|\Z)", prosa, re.S)
    for ref in re.findall(r"`([a-z0-9]+(?:-[a-z0-9]+)*)`", vizinhas + (nao_e.group(1) if nao_e else "")):
        if ref not in nomes and not (RAIZ / "plugins" / ref).is_dir():
            erro(onde, f"cita skill inexistente: {ref}")


def validar_plugins():
    mercado = json.loads((RAIZ / ".claude-plugin" / "marketplace.json").read_text(encoding="utf-8"))
    listados = {}
    for p in mercado["plugins"]:
        listados[p["name"]] = p
        if not (RAIZ / p["source"]).is_dir():
            erro("marketplace.json", f"source inexistente: {p['source']}")
    for d in sorted((RAIZ / "plugins").iterdir()):
        if not d.is_dir():
            continue
        man = d / ".claude-plugin" / "plugin.json"
        if not man.exists():
            erro(d.name, "sem .claude-plugin/plugin.json")
            continue
        dados = json.loads(man.read_text(encoding="utf-8"))
        if dados["name"] != d.name:
            erro(d.name, "nome do plugin difere da pasta")
        if d.name not in listados:
            erro(d.name, "plugin fora do marketplace.json")
        elif listados[d.name]["description"] != dados["description"]:
            erro(d.name, "descrição diferente entre plugin.json e marketplace.json")
        if "dependencies" in dados:  # pacote que só reúne os outros
            outros = {x.name for x in (RAIZ / "plugins").iterdir() if x.is_dir()} - {d.name}
            if set(dados["dependencies"]) != outros:
                erro(d.name, f"dependências diferentes dos plugins existentes: {sorted(set(dados['dependencies']) ^ outros)}")
        elif not list((d / "skills").glob("*/SKILL.md")):
            erro(d.name, "plugin sem skills")


def validar_indice(arquivos):
    """O roteador precisa listar cada skill na linha do plugin certo."""
    texto = (RAIZ / "plugins/forja-nucleo/skills/forja/SKILL.md").read_text(encoding="utf-8")
    linhas = dict(re.findall(r"^\| \*\*(forja-[\w-]+)\*\*[^|]*\|(.+)\|$", texto, re.M))
    for a in arquivos:
        nome, plugin = a.parent.name, a.parents[2].name
        if f"`{nome}`" not in linhas.get(plugin, ""):
            erro("forja (índice)", f"falta `{nome}` na linha de {plugin}")
    listadas = sum(len(re.findall(r"`[\w-]+`", v)) for v in linhas.values())
    if listadas != len(arquivos):
        erro("forja (índice)", f"lista {listadas} skills, existem {len(arquivos)}")


def main():
    arquivos = skills()
    nomes = [a.parent.name for a in arquivos]
    for n in {n for n in nomes if nomes.count(n) > 1}:
        erro(n, "nome de skill repetido em mais de um plugin")
    for a in arquivos:
        validar_skill(a, set(nomes))
    validar_plugins()
    validar_indice(arquivos)
    for e in erros:
        print(f"ERRO  {e}")
    print(f"{len(arquivos)} skills verificadas, {len(erros)} erro(s).")
    return 1 if erros else 0


if __name__ == "__main__":
    sys.exit(main())
