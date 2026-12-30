#!/usr/bin/env python3
"""Valida a estrutura da biblioteca: skills, plugins, marketplace e links.

Uso: python3 scripts/validar.py            (só biblioteca padrão, sem dependências)
"""
import datetime
import json
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "scripts"))
from trechos import BLOCO, atualizar, ler_trechos, textos  # noqa: E402

ORIGENS = {"reel", "complementar"}
VERIFICACOES = {"demo", "script", "godot", "api", "unity", "fonte", "conhecimento"}
FONTES = {"turbo", "lag", "hover", "rally", "cinco-ferramentas", "sculta", "talos"}
SECOES = ["Quando usar", "Peça assim", "Como fazer", "Verifique", "Armadilhas", "Skills vizinhas"]
MAX_LINHAS = 260
MAX_DESC = 500
MIN_DESC = 120
# Linguagens em que um bloco é código de jogo. Comando de terminal, JSON e texto ficam de fora.
CODIGO = {"js", "mjs", "ts", "gdscript", "glsl", "gdshader", "python", "csharp", "cs", "cpp", "ini"}
AVISO = re.compile(r"\bnão (?:foi |foram )?executad[oa]s?\b", re.I)
TESTADO = re.compile(r"(?<!não )(?<!não foi )(?<!não foram )\b(?:testad|executad)[oa]s?\b", re.I)
DATA = re.compile(r"\b(?:abert|lid|conferid|consultad|executad|medid)[oa]s?\b[^.\n]{0,60}?\bem (\d\d)/(\d\d)/(\d{4})", re.I)
# O que um teste de Godot pode dizer que mede, e a chamada que prova a medição. Gravar e ler a mesma propriedade não mede nada.
MEDIDAS = {"pixels": r"get_image\(", "chamadas": r"RENDERING_INFO_", "física": r"physics_frame|move_and_|direct_space_state",
           "tempo": r"process_frame|create_timer|get_ticks_", "som": r"AudioEffect(?:Capture|Record)|get_playback_position|get_bus_peak",
           "arquivo": r"FileAccess|DirAccess|ResourceSaver|ConfigFile", "entrada": r"parse_input_event|push_input"}
SEM_ENGINE = {"Quando usar", "Peça assim", "Skills vizinhas"}  # aqui a engine é só assunto, e não instrução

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


def secoes(corpo):
    """Parte o texto nos títulos que estão fora de bloco de código: [(título ##, títulos até aqui, texto)]."""
    saida, h2, h3, atual, cerca = [("", "", [])], "", "", None, False
    for linha in corpo.split("\n"):
        if linha.startswith("```"):
            cerca = not cerca
        m = None if cerca else re.match(r"^(#{2,4}) (.+)$", linha)
        if m and len(m.group(1)) == 2:
            h2, h3 = m.group(2), ""
        elif m:
            h3 = m.group(2)
        if m:
            saida.append((h2, f"{h2} / {h3}" if h3 else h2, []))
        else:
            saida[-1][2].append(linha)
    return [(a, b, "\n".join(c)) for a, b, c in saida]


def ler_mutantes():
    """Os estragos que provam cada teste: {(skill, arquivo do teste)} e {(skill, arquivo estragado): [trecho original]}."""
    testes, trocas = set(), {}
    for pasta in ("defeitos", "mutantes"):
        for f in sorted((RAIZ / "bancada" / pasta).glob("*.json")):
            for d in json.loads(f.read_text(encoding="utf-8")):
                for t in d.get("testes", []) if pasta == "defeitos" else [d]:
                    if not t.get("desfazer") or not d.get("skill"):
                        continue
                    testes.add((d["skill"], t["arquivo"]))
                    for x in t["desfazer"]:
                        trocas.setdefault((d["skill"], x["arquivo"]), []).append(x["de"])
    return testes, trocas


def estragado(texto, faixas, trocas):
    """Algum estrago conhecido mexe dentro do trecho publicado?"""
    linhas = [0]
    for linha in texto.split("\n"):
        linhas.append(linhas[-1] + len(linha) + 1)
    for de in trocas:
        i = texto.find(de)
        if i >= 0 and any(i < linhas[b] and i + len(de) > linhas[a - 1] for a, b in faixas):
            return True
    return False


def validar_prova(d, onde, verif, mutantes):
    """O texto só pode dizer que foi testado o que veio de um arquivo que roda."""
    testes, trocas = mutantes
    for p in atualizar(d, gravar=False):
        erro(onde, p)
    for arq in textos(d):
        corpo = ler_frontmatter(arq.read_text(encoding="utf-8"))[1]
        partes = secoes(corpo)
        aviso_geral = arq.name == "SKILL.md" and AVISO.search(partes[0][2]) or arq.name != "SKILL.md" and AVISO.search(corpo.split("\n## ")[0])
        for h2, titulo, texto in partes:
            nome = f"{arq.name}, '{titulo or 'abertura'}'"
            for m in BLOCO.finditer(texto):
                origem = m.group("origem")
                if origem and origem.split("#")[0].endswith("api.gd"):
                    if TESTADO.search(titulo) or "API" not in titulo:
                        erro(onde, f"{nome}: código de api.gd não foi testado; o título precisa dizer que só a API foi conferida")
                elif origem and origem.split("#")[0].endswith((".gd", ".py")):
                    alvo, _, trecho = origem.partition("#")
                    if (d / alvo).is_file():
                        fonte = (d / alvo).read_text(encoding="utf-8")
                        faixas = ler_trechos(fonte).get(trecho, ("", []))[1]
                        if faixas and not estragado(fonte, faixas, trocas.get((d.name, alvo), [])):
                            erro(onde, f"{nome}: nenhum mutante estraga o trecho {origem}, então nada prova que o teste depende dele (registre em bancada/mutantes/)")
                elif origem and origem.split("#")[0].endswith(".cs") and TESTADO.search(re.sub(r"lógica foi testada", "", titulo)) or origem and origem.split("#")[0].endswith(".cs") and not (aviso_geral or AVISO.search(titulo + texto[:m.start()])):
                    erro(onde, f"{nome}: C# compila e tem a lógica testada, mas não rodou no editor; diga 'não executado aqui; confirme na sua versão'")
                elif origem == "bancada":
                    if not any(f"skill('{d.name}')" in t.read_text(encoding="utf-8") for t in (RAIZ / "bancada" / "testes").glob("*.mjs")):
                        erro(onde, f"{nome}: nenhum teste de bancada/testes/ lê e executa os blocos desta skill")
                elif not origem and m.group("lingua") in CODIGO:
                    if TESTADO.search(titulo):
                        erro(onde, f"{nome}: bloco sem origem em seção que se diz testada (use ```{m.group('lingua')} demo/arquivo#trecho)")
                    elif not AVISO.search(titulo + "\n" + texto[:m.start()]) and not aviso_geral:
                        erro(onde, f"{nome}: bloco de código sem origem nem aviso (aponte o trecho testado ou escreva 'não executado aqui' antes dele)")
            prosa = sem_codigo(texto)
            if h2 not in SEM_ENGINE and re.search(r"\b(?:Unity|Unreal)\b", titulo + prosa) and not aviso_geral and not AVISO.search(titulo + prosa):
                erro(onde, f"{nome}: fala de Unity ou Unreal sem 'não executado aqui; confirme na sua versão'")
            for linha in prosa.split("\n"):
                if "bancada/" in linha and not re.search(r"repositório da Forja", linha):
                    erro(onde, f"{nome}: manda usar bancada/ sem dizer que ela só existe no repositório da Forja")
            if h2 == "Verifique" and titulo == "Verifique":
                primeiro = next((x for x in prosa.split("\n") if x.strip()), "")
                if not primeiro or "bancada/" in primeiro:
                    erro(onde, "'Verifique' precisa começar por algo que funciona no projeto da pessoa")
    if "fonte" in verif:
        limite = datetime.date.today() + datetime.timedelta(days=1)  # o fuso de quem escreveu pode estar adiantado
        datadas = [s for arq in textos(d) for _, _, s in secoes(ler_frontmatter(arq.read_text(encoding="utf-8"))[1])
                   if re.search(r"https?://", s) and any(datetime.date(int(a), int(m), int(dia)) <= limite for dia, m, a in DATA.findall(s))]
        if not datadas:
            erro(onde, "selo 'fonte' sem link e data juntos na mesma seção (por exemplo: [página](https://...), aberta em 29/12/2026)")
    for f in ("demo/teste.gd", "demo/teste_render.gd"):
        if (d / f).is_file():
            fonte = (d / f).read_text(encoding="utf-8")
            dito = re.search(r"^# mede: (.+)$", fonte, re.M)
            medidas = [x.strip() for x in dito.group(1).split(",")] if dito else []
            if not medidas or any(x not in MEDIDAS for x in medidas):
                erro(onde, f"{f} precisa da linha '# mede: ...' com um destes: {', '.join(MEDIDAS)}")
            for x in medidas:
                if x in MEDIDAS and not re.search(MEDIDAS[x], fonte):
                    erro(onde, f"{f} diz que mede {x}, mas não usa nenhuma chamada que meça isso")
    for f in ["demo/teste.gd", "demo/teste_render.gd", *(f"demo/unity/{x.name}" for x in sorted((d / "demo" / "unity").glob("*Testes.cs"))), *(f"scripts/{x.name}" for x in sorted((d / "scripts").glob("*")) if x.suffix in (".py", ".mjs"))]:
        if (d / f).is_file() and (d.name, f) not in testes:
            erro(onde, f"{f} não tem mutante: um teste vazio passaria (registre em bancada/mutantes/{d.parents[1].name}.json)")


def validar_skill(arq, nomes, mutantes):
    onde = arq.parent.relative_to(RAIZ).as_posix()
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
        "api": (d / "demo" / "api.gd").exists(),
        "unity": any((d / "demo" / "unity").glob("*Testes.cs")),
        "script": any((d / "scripts").glob("*.py")) or any((d / "scripts").glob("*.mjs")),
    }
    for tipo, existe in provas.items():
        if existe != (tipo in verif):
            erro(onde, f"forja-verificacao e arquivos discordam sobre '{tipo}'")
    if "demo" in verif and not (d / "demo" / "antes-depois.jpg").exists():
        erro(onde, "falta demo/antes-depois.jpg (rode visual.mjs com --gravar)")
    validar_prova(d, onde, verif, mutantes)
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
    # O SKILL.md aponta as referências, e uma referência pode apontar o script ou o modelo que só interessa a ela.
    referencias = "".join(x.read_text(encoding="utf-8") for x in textos(d)[1:])
    for sub in ("references", "scripts", "assets"):
        for f in (d / sub).glob("*") if (d / sub).exists() else []:
            if f.is_file() and f.name not in corpo and (sub == "references" or f.name not in referencias):
                erro(onde, f"{sub}/{f.name} não é citado no SKILL.md" + ("" if sub == "references" else " nem em references/"))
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
    mutantes = ler_mutantes()
    for a in arquivos:
        validar_skill(a, set(nomes), mutantes)
    validar_plugins()
    validar_indice(arquivos)
    for e in erros:
        print(f"ERRO  {e}")
    print(f"{len(arquivos)} skills verificadas, {len(erros)} erro(s).")
    return 1 if erros else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
