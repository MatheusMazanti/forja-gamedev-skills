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
from trechos import atualizar, ler_blocos, ler_trechos, sem_codigo, textos  # noqa: E402

ORIGENS = {"reel", "complementar"}
VERIFICACOES = {"demo", "script", "godot", "api", "unity", "unreal", "luau", "fonte", "conhecimento"}
FONTES = {"turbo", "lag", "hover", "rally", "cinco-ferramentas", "sculta", "talos"}
SECOES = ["Quando usar", "Peça assim", "Como fazer", "Verifique", "Armadilhas", "Skills vizinhas"]
MAX_LINHAS = 260
MAX_DESC = 500
MIN_DESC = 120
# Só o que está aqui dispensa origem e aviso. Todo o resto, inclusive bloco sem linguagem, conta como código de jogo.
NAO_CODIGO = {"bash", "sh", "powershell", "console", "text", "json", "yaml", "xml", "markdown", "csv", "mermaid"}
# De que arquivo cada linguagem pode sair. JavaScript guardado como texto dentro de um .py, por exemplo, nunca rodou.
ORIGENS_DE = {".js": {"js", "glsl"}, ".mjs": {"js", "glsl"}, ".gd": {"gdscript"}, ".gdshader": {"gdshader", "glsl"}, ".py": {"python"}, ".cs": {"csharp"},
              ".cfg": {"ini"}, ".ini": {"ini"}, ".cpp": {"cpp"}, ".h": {"cpp"}, ".luau": {"luau"}}
AVISO = re.compile(r"\bnão (?:foi |foram )?executad[oa]s?\b", re.I)
DATA = re.compile(r"\b(?:abert|lid|conferid|consultad|executad|medid)[oa]s?\b[^.\n]{0,60}?\bem (\d\d/\d\d/\d{4})", re.I)
# O que um teste de Godot pode dizer que mede, e a chamada que prova a medição. Gravar e ler a mesma propriedade não mede nada.
MEDIDAS = {"pixels": r"get_image\(", "chamadas": r"RENDERING_INFO_", "física": r"physics_frame|move_and_|direct_space_state",
           "tempo": r"process_frame|create_timer|get_ticks_", "som": r"AudioEffect(?:Capture|Record)|get_playback_position|get_bus_peak",
           "arquivo": r"FileAccess|DirAccess|ResourceSaver|ConfigFile", "entrada": r"parse_input_event|push_input"}
CSHARP_DO_GODOT = "demo/godot-csharp/"  # roda de verdade, em bancada/godot-csharp.mjs: vale a regra do GDScript, e não a da Unity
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


def diz_testado(titulo):
    """O título afirma que o código rodou? Uma negação antes ("não executado", "nunca testado") não conta."""
    return bool(re.search(r"\b(?:testad|executad)[oa]s?\b", re.sub(r"\b(?:não|nunca|sem ser)\b(?: \w+){0,2}? (?:testad|executad)[oa]s?\b|lógica foi testada", "", titulo, flags=re.I), re.I))


def ler_data(texto):
    """'29/12/2026' vira data, ou None se ela não existe (mês antes do dia, por exemplo)."""
    try:
        return datetime.datetime.strptime(texto, "%d/%m/%Y").date()
    except ValueError:
        return None


def secoes(corpo):
    """Parte o texto nos títulos que estão fora de bloco de código: [(título ##, títulos até aqui, texto)]."""
    dentro = {n for b in ler_blocos(corpo) for n in range(b.inicio, b.fim + 1)}
    saida, h2, h3 = [("", "", [])], "", ""
    for n, linha in enumerate(corpo.split("\n"), 1):
        m = None if n in dentro else re.match(r"^(#{2,4}) (.+)$", linha)
        if m and len(m.group(1)) == 2:
            h2, h3 = m.group(2), ""
        elif m:
            h3 = m.group(2)
        if m:
            saida.append((h2, f"{h2} / {h3}" if h3 else h2, []))
        else:
            saida[-1][2].append(linha)
    return [(a, b, "\n".join(c)) for a, b, c in saida]


def faixa_do_teste(nome, texto):
    """Linhas que são o teste, e não o código ensinado. Estragar o próprio teste não prova nada sobre o código."""
    if nome.endswith((".gd", "Testes.cs", "Testes.cpp")):
        try:
            publicadas = {n for _, faixas in ler_trechos(texto).values() for a, b in faixas for n in range(a, b + 1)}
        except ValueError:
            publicadas = set()
        return {n for n in range(1, texto.count("\n") + 2) if n not in publicadas} if re.search(r"(?:^|/)(?:teste|teste_render)\.gd$|Testes\.(?:cs|cpp)$", nome) else set()
    linhas, dentro, saida = texto.split("\n"), False, set()
    for n, linha in enumerate(linhas, 1):
        if re.match(r"(?:export )?(?:async )?(?:def|function) (?:testar|autoteste|teste)\b", linha):
            dentro = True
        elif dentro and linha and not linha[0].isspace() and linha[0] not in ")}]":
            dentro = False
        if dentro:
            saida.add(n)
    return saida


def ler_mutantes():
    """Os estragos que provam cada teste: {(skill, arquivo do teste): [(tabela, [(arquivo, trecho original)])]}.

    "tabela": true marca o teste que mede uma tabela do texto, e não um código ensinado: nele, o estrago mexe no próprio teste."""
    achados = {}
    for pasta in ("defeitos", "mutantes"):
        for f in sorted((RAIZ / "bancada" / pasta).glob("*.json")):
            for d in json.loads(f.read_text(encoding="utf-8")):
                for t in d.get("testes", []) if pasta == "defeitos" else [d]:
                    if t.get("desfazer") and d.get("skill"):
                        achados.setdefault((d["skill"], t["arquivo"]), []).append((t.get("tabela", False), [(x["arquivo"], x["de"]) for x in t["desfazer"]]))
    return achados


def linhas_mexidas(d, trocas):
    """Onde um estrago mexe: {arquivo: {linhas}}. Devolve None se alguma troca cai dentro do próprio teste."""
    mexidas = {}
    for arquivo, de in trocas:
        if not (d / arquivo).is_file():
            return None
        texto = (d / arquivo).read_text(encoding="utf-8")
        i = texto.find(de)
        if i < 0:
            return None
        a = texto.count("\n", 0, i) + 1
        linhas = set(range(a, a + de.rstrip("\n").count("\n") + 1))
        if linhas & faixa_do_teste(arquivo, texto):
            return None
        mexidas.setdefault(arquivo, set()).update(linhas)
    return mexidas


def validar_prova(d, onde, verif, mutantes):
    """O texto só pode dizer que foi testado o que veio de um arquivo que roda."""
    problemas = atualizar(d, gravar=False)
    for p in problemas:
        erro(onde, p)
    if any("não fecha" in p for p in problemas):
        return
    # Só vale o estrago que mexe no código ensinado. O que muda a condição do teste passaria com um teste vazio.
    validos = {alvo: [m for m in ({"tabela": {0}} if tabela else linhas_mexidas(d, trocas) for tabela, trocas in lista) if m] for (skill, alvo), lista in mutantes.items() if skill == d.name}
    for arq in textos(d):
        principal, corpo = arq.name == "SKILL.md", ler_frontmatter(arq.read_text(encoding="utf-8"))[1]
        nome_arq = arq.relative_to(d).as_posix()
        partes = secoes(corpo)
        aviso_geral = bool(AVISO.search(sem_codigo(partes[0][2])))
        com_origem = False
        for h2, titulo, texto in partes:
            nome, prosa, linhas = f"{nome_arq}, '{titulo or 'abertura'}'", sem_codigo(texto), texto.split("\n")
            for b in ler_blocos(texto):
                antes = titulo + "\n" + sem_codigo("\n".join(linhas[:b.inicio - 1]))
                alvo, _, trecho = b.origem.partition("#")
                extensao = Path(alvo).suffix
                com_origem |= bool(b.origem) and not alvo.endswith("api.gd")
                if b.origem == "bancada":
                    if not any(f"skill('{d.name}')" in t.read_text(encoding="utf-8") for t in (RAIZ / "bancada" / "testes").glob("*.mjs")):
                        erro(onde, f"{nome}: nenhum teste de bancada/testes/ lê e executa os blocos desta skill")
                elif b.origem:
                    if b.lingua not in ORIGENS_DE.get(extensao, set()):
                        erro(onde, f"{nome}: bloco '{b.lingua}' não combina com o arquivo {alvo}: código guardado como texto em outro arquivo não rodou")
                    if alvo.endswith("api.gd"):
                        if diz_testado(titulo) or "API" not in titulo:
                            erro(onde, f"{nome}: código de api.gd não foi testado; o título precisa dizer que só a API foi conferida")
                    elif extensao in (".cs", ".cpp", ".h") and not alvo.startswith(CSHARP_DO_GODOT):
                        casa = "demo/unity/" if extensao == ".cs" else "demo/unreal/"
                        if not alvo.startswith(casa):
                            erro(onde, f"{nome}: código {extensao} publicado precisa ficar em {casa}, que a bancada compila")
                        if diz_testado(titulo) or not (aviso_geral or AVISO.search(antes)):
                            erro(onde, f"{nome}: o código compila e tem a lógica testada, mas não rodou no editor; diga 'não executado aqui; confirme na sua versão'")
                    elif extensao not in (".js", ".mjs") and (d / alvo).is_file():  # o JavaScript é conferido pela cobertura, na bancada
                        try:
                            faixas = ler_trechos((d / alvo).read_text(encoding="utf-8")).get(trecho, ("", []))[1]
                        except ValueError:
                            continue  # atualizar() já disse onde está a marca errada
                        dentro = {n for a, z in faixas for n in range(a, z + 1)}
                        if dentro and not any(m.get(alvo, set()) & dentro for ms in validos.values() for m in ms):
                            erro(onde, f"{nome}: nenhum mutante estraga o trecho {b.origem}, então nada prova que o teste depende dele (registre em bancada/mutantes/)")
                elif b.lingua not in NAO_CODIGO:
                    if diz_testado(titulo):
                        erro(onde, f"{nome}: bloco sem origem em seção que se diz testada (use ```{b.lingua or 'linguagem'} demo/arquivo#trecho)")
                    elif not AVISO.search(antes) and not aviso_geral:
                        erro(onde, f"{nome}: bloco de código sem origem nem aviso (aponte o trecho testado ou escreva 'não executado aqui' antes dele)")
                if "bancada/" in b.codigo and "repositório da Forja" not in sem_codigo("\n".join(linhas[:b.inicio - 1])):
                    erro(onde, f"{nome}: bloco manda usar bancada/ sem dizer antes que ela só existe no repositório da Forja")
            # Instrução de engine é a que cita menu, ajuste ou API: vem com `código` ou *itálico*. Só mencionar a engine não pede aviso.
            engine = re.compile(r"\b(?:Unity|Unreal)\b")
            instrui = engine.search(titulo) or any(engine.search(x) and re.search(r"`[^`]+`|(?<!\*)\*[^*\s][^*]*\*(?!\*)", x) for x in prosa.split("\n"))
            if h2 not in SEM_ENGINE and instrui and not aviso_geral and not AVISO.search(titulo + "\n" + prosa):
                erro(onde, f"{nome}: fala de Unity ou Unreal sem 'não executado aqui; confirme na sua versão'")
            for linha in prosa.split("\n"):
                if "bancada/" in linha and "repositório da Forja" not in linha:
                    erro(onde, f"{nome}: manda usar bancada/ sem dizer que ela só existe no repositório da Forja")
            if h2 == "Verifique" and titulo == "Verifique":
                blocos, primeira = ler_blocos(texto), next((n for n, x in enumerate(linhas, 1) if x.strip()), 0)
                comeco = next((b.codigo for b in blocos if b.inicio == primeira), linhas[primeira - 1] if primeira else "")
                if not comeco.strip() or "bancada/" in comeco:
                    erro(onde, "'Verifique' precisa começar por algo que funciona no projeto da pessoa")
            for texto_data in DATA.findall(texto):
                if not ler_data(texto_data):
                    erro(onde, f"{nome}: data inválida: {texto_data} (use dia/mês/ano)")
        if not principal and arq.stem in ("godot", "web", "unity", "unreal"):
            prova = next((x for x in corpo.split("\n")[1:] if x.strip()), "")
            if not prova.startswith("**Prova:** "):
                erro(onde, f"{nome_arq}: a primeira linha depois do título precisa ser '**Prova:** ...'")
            elif diz_testado(prova) and not com_origem:
                erro(onde, f"{nome_arq}: a linha Prova diz que o código foi executado, mas nenhum bloco tem origem")
    if "fonte" in verif:
        limite = datetime.date.today() + datetime.timedelta(days=1)  # o fuso de quem escreveu pode estar adiantado
        datadas = [s for arq in textos(d) for _, _, s in secoes(ler_frontmatter(arq.read_text(encoding="utf-8"))[1])
                   if re.search(r"https?://", s) and any(x and x <= limite for x in map(ler_data, DATA.findall(s)))]
        if not datadas:
            erro(onde, "selo 'fonte' sem link e data juntos na mesma seção (por exemplo: [página](https://...), aberta em 29/12/2026)")
    for f in ("demo/teste.gd", "demo/teste_render.gd"):
        if (d / f).is_file():
            fonte = (d / f).read_text(encoding="utf-8")
            dito, codigo = re.search(r"^# mede: (.+)$", fonte, re.M), re.sub(r"(?:^|(?<=\s))#.*$", "", fonte, flags=re.M)
            medidas = [x.strip() for x in dito.group(1).split(",")] if dito else []
            if not medidas or any(x not in MEDIDAS for x in medidas):
                erro(onde, f"{f} precisa da linha '# mede: ...' com um destes: {', '.join(MEDIDAS)}")
            for x in medidas:
                if x in MEDIDAS and not re.search(MEDIDAS[x], codigo):
                    erro(onde, f"{f} diz que mede {x}, mas não usa nenhuma chamada que meça isso")
    for f in ["demo/teste.gd", "demo/teste_render.gd", *(x.relative_to(d).as_posix() for x in sorted((d / CSHARP_DO_GODOT).rglob("*Testes.cs"))), *(x.relative_to(d).as_posix() for x in sorted((d / "assets").glob("*/testes/rodar.luau"))), *(f"demo/unity/{x.name}" for x in sorted((d / "demo" / "unity").glob("*Testes.cs"))), *(f"demo/unreal/{x.name}" for x in sorted((d / "demo" / "unreal").glob("*Testes.cpp"))),
              *(f"scripts/{x.name}" for x in sorted((d / "scripts").glob("*")) if x.suffix in (".py", ".mjs"))]:
        if (d / f).is_file() and not validos.get(f):
            erro(onde, f"{f} não tem mutante no código ensinado: um teste vazio passaria (registre em bancada/mutantes/{d.parents[1].name}.json)")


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
        "godot": (d / "demo" / "teste.gd").exists() or (d / "demo" / "teste_render.gd").exists() or (d / CSHARP_DO_GODOT / "Testes.cs").exists(),
        "api": (d / "demo" / "api.gd").exists(),
        "unity": any((d / "demo" / "unity").glob("*Testes.cs")),
        "unreal": any((d / "demo" / "unreal").glob("*Testes.cpp")),
        "luau": any((d / "assets").glob("*/testes/rodar.luau")),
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
    for outro in textos(d):
        for alvo in re.findall(r"\]\((?!https?:|#|mailto:)([^)#\s]+)", sem_codigo(outro.read_text(encoding="utf-8"))):
            if not (outro.parent / alvo).exists():
                erro(onde, f"{outro.relative_to(d).as_posix()}: link quebrado: {alvo}")
    # Arquivos de references/ e scripts/ só servem se a skill mandar o agente abri-los.
    # O SKILL.md aponta as referências, e uma referência pode apontar o script ou o modelo que só interessa a ela.
    referencias = "".join(x.read_text(encoding="utf-8") for x in textos(d)[1:])
    for sub in ("references", "scripts", "assets"):
        for f in (d / sub).rglob("*") if (d / sub).exists() else []:
            if f.is_file() and "__pycache__" not in f.parts and f.name not in corpo and (sub == "references" or f.name not in referencias):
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
