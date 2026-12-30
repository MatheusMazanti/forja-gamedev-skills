#!/usr/bin/env python3
"""Confere os scripts de um projeto Roblox no disco, sem abrir o Studio: o que nunca vai rodar, o que roda
duas vezes, o que perde dado ou compra e por onde o cliente fala com o servidor.

Uso:
  python3 conferir_roblox.py [pasta do projeto]
  python3 conferir_roblox.py --teste

Com *.project.json, segue o Rojo. Sem default.project.json, lê cada projeto que achar: um por lugar do jogo.
Sem nenhum, entende as pastas do Script Sync pelo nome do serviço no caminho (ServerScriptService/,
ReplicatedStorage/, StarterPlayerScripts/...).
Não confere tipo nem nome de API: isso é do luau-lsp, com os tipos do Roblox.
Linha que começa com "confira:" é suspeita, e não reprova. Sai com 0 sem problema, 1 com problema e 2 sem o que
ler ou com JSON inválido.
"""
import argparse
import contextlib
import io
import json
import os
import re
import sys
import tempfile
from collections import namedtuple
from pathlib import Path

SERVICOS = ("ServerScriptService", "ServerStorage", "ReplicatedStorage", "ReplicatedFirst", "StarterPlayerScripts", "StarterCharacterScripts", "StarterGui", "StarterPack", "Workspace")
COPIADOS = {"StarterPlayerScripts", "StarterCharacterScripts", "StarterGui", "StarterPack"}  # o Roblox clona o conteúdo para cada jogador
REPLICADOS = {"ReplicatedStorage", "ReplicatedFirst"} | COPIADOS
SO_SERVIDOR = {"ServerScriptService", "ServerStorage"}
IGNORAR = {".git", "node_modules", "Packages", "ServerPackages", "DevPackages", "_Index", "roblox_packages"}  # bibliotecas do Wally e do pesde
# O final do nome de arquivo, e a classe que cada ferramenta cria. Lido no código do Rojo 7.8.1 e na página do Script Sync em 30/12/2026.
ROJO = {"server": "Script Server", "client": "Script Client", "plugin": "Script Plugin"}
ROJO_LEGADO = {"server": "Script Legacy", "client": "LocalScript", "plugin": "Script Plugin"}  # emitLegacyScripts ausente ou true
SYNC = {"server": "Script Server", "client": "Script Client", "plugin": "Script Plugin", "local": "LocalScript", "legacy": "Script Legacy"}
TOKEN = re.compile(r"--\[(=*)\[.*?\]\1\]|--[^\n]*|\[(=*)\[.*?\]\2\]|\"(?:\\.|[^\"\\\n])*\"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`", re.S)
Arquivo = namedtuple("Arquivo", "nome servico classe texto codigo")  # texto: sem comentário; codigo: também sem o miolo das strings


def ler(caminho):
    return caminho.read_bytes().decode("utf-8-sig", "ignore").replace("\r\n", "\n")


def apagar(fonte, strings):
    """Troca comentário (e, com strings, o miolo das strings) por espaços, sem mudar o número das linhas."""
    return TOKEN.sub(lambda m: re.sub(r"[^\n]", " ", m[0]) if m[0].startswith("--") else m[0][0] + re.sub(r"[^\n]", " ", m[0][1:-1]) + m[0][-1] if strings else m[0], fonte)


def linha(texto, i):
    return texto.count("\n", 0, i) + 1


def fim_da_funcao(codigo, i):
    """Onde termina a função cuja palavra "function" começa em i."""
    fundo, laco = 0, False
    for m in re.compile(r"\b(function|if|for|while|do|repeat|then|end|until)\b").finditer(codigo, i):
        p = m[1]
        if p == "if" and re.search(r"(?:[=(,{]|\breturn|\band|\bor|\bthen|\belse)\s*$", codigo[:m.start()]):
            continue  # if usado como valor não tem end
        if p in ("for", "while"):
            laco = True
        elif p == "do" and laco:
            laco = False
            fundo += 1
        elif p in ("function", "if", "do", "repeat"):
            fundo += 1
        elif p in ("end", "until"):
            fundo -= 1
            if not fundo:
                return m.end()
    return len(codigo)


def fecha(codigo, abre):
    """O índice do parêntese que fecha o que está em codigo[abre]."""
    fundo = 0
    for i in range(abre, len(codigo)):
        fundo += {"(": 1, ")": -1}.get(codigo[i], 0)
        if not fundo:
            return i
    return len(codigo)


class Ilegivel(Exception):
    """Um JSON que ninguém consegue ler: conferir o resto daria uma resposta errada."""


def ler_json(caminho):
    """O Rojo aceita comentário e vírgula sobrando no JSON; o Python, não."""
    texto = re.sub(r'("(?:\\.|[^"\\])*")|//[^\n]*|/\*.*?\*/', lambda m: m[1] or re.sub(r"[^\n]", " ", m[0]), ler(caminho), flags=re.S)
    try:
        dados = json.loads(re.sub(r",(\s*[}\]])", r"\1", texto))
    except json.JSONDecodeError as erro:
        raise Ilegivel(f"{caminho}: JSON inválido na linha {erro.lineno}") from None
    if not isinstance(dados, dict):
        raise Ilegivel(f"{caminho}: JSON inválido, precisa ser um objeto entre chaves")
    return dados


def campo(dados, nome):
    """O objeto dentro de outro, ou {} se ele falta ou é de outro tipo."""
    return dados[nome] if isinstance(dados.get(nome), dict) else {}


def classe_de(arquivo, tabela):
    """(classe, final do nome). No Rojo, x.meta.json ao lado de x.server.luau pode trocar o RunContext."""
    partes = arquivo.name.split(".")
    final = partes[-2] if len(partes) > 2 else ""
    classe, meta = tabela.get(final, "ModuleScript"), arquivo.with_name(f"{partes[0]}.meta.json")
    if tabela is not SYNC and classe.startswith("Script") and meta.is_file():
        classe = "Script " + str(campo(ler_json(meta), "properties").get("RunContext") or classe[7:])
    return classe, final


def servico_do_caminho(arquivo, pasta):
    return next((p for p in reversed(Path(os.path.relpath(arquivo, pasta)).parts[:-1]) if p in SERVICOS), "")


def ler_projeto(projeto, lidos, servico="", dentro_de=()):
    """{arquivo: (serviço, classe, final do nome)} do que o Rojo monta com este *.project.json."""
    lidos.add(projeto)
    dados, achados = ler_json(projeto), {}
    tabela = ROJO if dados.get("emitLegacyScripts") is False else ROJO_LEGADO

    def incluir(alvo, servico):
        outro = alvo / "default.project.json"
        if alvo.is_file() and alvo.suffix in (".luau", ".lua"):
            achados.setdefault(alvo, (servico or servico_do_caminho(alvo, projeto.parent), *classe_de(alvo, tabela)))
        elif outro.is_file() and outro not in (projeto, *dentro_de):  # o Rojo segue o projeto da pasta, e não a pasta
            for f, x in ler_projeto(outro, lidos, servico, (projeto, *dentro_de)).items():
                achados.setdefault(f, x)
        elif alvo.is_dir():
            for f in sorted(alvo.iterdir()):
                if f.name not in IGNORAR and not f.is_symlink():
                    incluir(f, servico)

    def andar(no, servico):
        caminho = no.get("$path")
        if isinstance(caminho, dict):
            caminho = caminho.get("optional")
        if caminho:
            incluir((projeto.parent / caminho).resolve(), servico)
        for nome, filho in no.items():
            if not nome.startswith("$") and isinstance(filho, dict):
                andar(filho, nome if nome in SERVICOS else servico)

    andar(campo(dados, "tree"), servico)
    return achados


def achar_grupos(raiz):
    """([(projeto do Rojo ou None, {arquivo: (serviço, classe, final do nome)})], projetos que ninguém leu)."""
    grupos, lidos, soltos = [], set(), {}

    def descer(pasta):
        padrao = pasta / "default.project.json"
        projetos = [padrao] if padrao.is_file() else sorted(pasta.glob("*.project.json"))
        grupos.extend((p, ler_projeto(p, lidos)) for p in projetos)
        for f in [] if projetos else sorted(pasta.iterdir()):
            if f.is_dir() and f.name not in IGNORAR and not f.is_symlink():
                descer(f)
            elif f.is_file() and f.suffix in (".luau", ".lua"):
                soltos[f] = (servico_do_caminho(f, raiz), *classe_de(f, SYNC))

    if raiz.is_file():
        return [(raiz, ler_projeto(raiz, lidos))], []
    descer(raiz)
    if soltos or not grupos:
        grupos.append((None, soltos))
    return grupos, sorted(p for p in raiz.rglob("*.project.json") if p not in lidos and not IGNORAR & set(p.relative_to(raiz).parts))


def conferir_lugar(nome, servico, classe, final, rojo):
    """(problema ou "", suspeita ou ""): o script que o Roblox ignora em silêncio, o que roda duas vezes e o que entrega código ao cliente."""
    if rojo and final in ("local", "legacy"):
        return f"{nome}: o Rojo não conhece .{final}.luau, que é do Script Sync: vira ModuleScript e nunca roda", ""
    if servico == "ServerStorage" and classe != "ModuleScript":
        return "", f"{nome}: script em ServerStorage só roda se alguém o clonar para outro lugar"
    if classe == "LocalScript" and servico in ("ReplicatedStorage", "Workspace", "ServerScriptService"):
        return f"{nome}: LocalScript em {servico} nunca roda. " + ("Ponha emitLegacyScripts false no projeto, ou mude para StarterPlayerScripts" if rojo and servico == "ReplicatedStorage" else "Use RunContext Client em ReplicatedStorage, ou mude para StarterPlayerScripts"), ""
    if classe == "Script Legacy" and servico in ("ReplicatedStorage", "ReplicatedFirst", "StarterPlayerScripts"):
        return f"{nome}: script de servidor em {servico} nunca roda ali, só se for clonado. Mude para ServerScriptService", ""
    if classe == "Script Client" and servico in COPIADOS:
        return f"{nome}: RunContext Client em {servico} roda duas vezes, a do original e a da cópia. Mude para ReplicatedStorage", ""
    if classe == "Script Client" and servico == "ServerScriptService":
        return f"{nome}: script de cliente em {servico} não chega ao cliente. Mude para ReplicatedStorage", ""
    if classe == "Script Server" and servico in REPLICADOS:
        return f"{nome}: script de servidor em {servico} vai junto para o cliente, que lê o código. Mude para ServerScriptService", ""
    return "", ""


def parametros(codigo, i):
    """(argumentos do cliente, corpo) da função que começa em i, ou None."""
    m = re.compile(r"function\s*[\w.:]*\s*(?:<[^>]*>)?\(").match(codigo, i)
    if not m:
        return None
    fim = fecha(codigo, m.end() - 1)
    corpo = codigo[fim + 1:fim_da_funcao(codigo, i)]
    nomes = [p.split(":")[0].strip() for p in codigo[m.end():fim].split(",")]
    abertos = re.search(r"\blocal\s+(\w[\w, ]*?)\s*=\s*\.\.\.", corpo)
    if nomes[-1] == "..." and abertos:  # local acao, n = ...
        nomes[-1:] = re.findall(r"\w+", abertos[1])
    return [p for p in (nomes if nomes[0] == "..." else nomes[1:]) if p], corpo


def conferido(nome, corpo):
    """O parâmetro passa por uma pergunta sobre ele: typeof(x), x == 1, x % 1 == 0, x:IsA(...), validar(x)?
    tonumber(x) e x == nil não contam: NaN passa pelos dois. Vale conferir o número que saiu de tonumber(x)."""
    numero = re.search(rf"\b(\w+)\s*=\s*tonumber\s*\(\s*{re.escape(nome)}\s*[,)]", corpo)
    if numero and numero[1] != nome and conferido(numero[1], corpo):
        return True
    x = r"\.\.\." if nome == "..." else rf"\b{nome}\b"
    return re.search(rf"\b(?:typeof|type|isfinite|assert|\w*(?:[Vv]alid|[Cc]heck|[Cc]onfer|[Ss]anit)\w*)\s*\([^()\n]*{x}|{x}\s*(?:(?:%\s*1\s*)?[=~]=(?!\s*nil\b)|:IsA\b)|(?<!nil)(?<!nil )[=~]=\s*{x}|\bt\.\w+\s*\([^\n]*{x}", corpo)


def portas(a):
    """[(linha, evento, argumentos do cliente que ninguém conferiu)] de cada entrada do cliente neste arquivo."""
    achadas = []
    for m in re.finditer(r"\.OnServerEvent\s*:\s*(?:Connect|Once)\s*\(\s*|\.OnServerInvoke\s*=\s*", a.codigo):
        evento, i = "OnServerInvoke" if "Invoke" in m[0] else "OnServerEvent", m.end()
        if not a.codigo.startswith("function", i):
            nome = re.compile(r"(\w+)\s*(?=[)\n;]|$)").match(a.codigo, i)
            dona = nome and re.search(rf"\bfunction\s+{nome[1]}\s*[<(]", a.codigo)
            i = dona.start() if dona else -1
        funcao = parametros(a.codigo, i) if i >= 0 else None
        crus = [p for p in funcao[0] if re.fullmatch(r"\w+|\.\.\.", p) and p.strip("_") and re.search(rf"(?<!\w){re.escape(p)}(?!\w)", funcao[1]) and not conferido(p, funcao[1])] if funcao else []
        achadas.append((linha(a.codigo, m.start()), evento, crus))
    return achadas


def conferir_arquivo(a):
    problemas, suspeitas, onde = [], [], lambda m: f"{a.nome}:{linha(a.codigo, m.start())}"
    cliente = a.classe in ("LocalScript", "Script Client")
    for m in re.finditer(r"\b(DataStoreService|ServerStorage|ServerScriptService)\b|\.(ProcessReceipt)\s*=[^=]", a.texto):
        coisa = m[1] or m[2]
        if cliente:
            problemas.append(f"{onde(m)}: {coisa} não funciona no cliente")
            break
        if a.classe == "ModuleScript" and a.servico in REPLICADOS and m[1] != "ServerStorage":
            suspeitas.append(f"{onde(m)}: módulo em {a.servico} usa {coisa}. O cliente recebe este código: mude para ServerScriptService")
            break
    for m in re.finditer(r":UpdateAsync\s*\(", a.codigo):
        chamada = a.codigo[m.end() - 1:fecha(a.codigo, m.end() - 1)]
        espera = re.search(r"\btask\.wait\s*\(|(?<![\w.:])wait\s*\(|:\w+Async\s*\(|:WaitForChild\s*\(|:Wait\s*\(", chamada)
        if espera:
            problemas.append(f"{onde(m)}: a função de UpdateAsync espera ({espera[0].strip()}...), e ela não pode")
    for m in re.finditer(r"(?<![\w.:])require\s*\(\s*(\d+)\s*\)", a.codigo):
        problemas.append(f"{onde(m)}: require({m[1]}) roda no seu servidor um código que outra pessoa pode trocar. Copie o módulo para o projeto")
    for m in re.finditer(r":InvokeClient\s*\(", a.codigo):
        suspeitas.append(f"{onde(m)}: InvokeClient prende o servidor até o cliente responder, e ele pode nunca responder. Use FireClient")
    for m in re.finditer(r"\bPromptProductPurchaseFinished\b", a.codigo):
        suspeitas.append(f"{onde(m)}: PromptProductPurchaseFinished não prova compra. Entregue só em ProcessReceipt")
    if re.search(r"\bPurchaseGranted\b", a.codigo) and not re.search(r"\bPurchaseId\b|[Rr]ecibo", a.codigo):
        suspeitas.append(f"{a.nome}: confirma compra sem olhar PurchaseId. O mesmo recibo pode chegar duas vezes")
    sets = [m for m in re.finditer(r":SetAsync\s*\(", a.codigo)]
    if sets and re.search(r"\bDataStoreService\b|\bGetDataStore\b", a.codigo + a.texto):
        suspeitas.append(f"{onde(sets[0])}: SetAsync grava por cima do que outro servidor salvou. Para dados de jogador, UpdateAsync")
    return problemas, suspeitas


def conferir_grupo(base, projeto, achados):
    """(problemas, suspeitas, portas) de um lugar do jogo."""
    problemas, suspeitas, entradas, arquivos, frouxos, perdidos = [], [], [], [], 0, []
    for caminho, (servico, classe, final) in achados.items():
        nome = caminho.relative_to(base).as_posix() if base in caminho.parents else str(caminho)
        fonte = ler(caminho)
        frouxos += not re.match(r"(?:\s*--[^\n]*\n)*\s*--!strict\b", fonte)
        a = Arquivo(nome, servico, classe, apagar(fonte, False), apagar(fonte, True))
        arquivos.append(a)
        if not servico and (projeto is None or classe != "ModuleScript"):
            perdidos.append(nome)
        lugar, duvida = conferir_lugar(nome, servico, classe, final, projeto is not None)
        novos, duvidas = conferir_arquivo(a)
        problemas += [x for x in (lugar, *novos) if x]
        suspeitas += [x for x in (duvida, *duvidas) if x]
        for n, evento, crus in portas(a):
            entradas.append(f"{nome}:{n} {evento}")
            if crus:
                suspeitas.append(f"{nome}:{n}: {evento} usa o que o cliente mandou sem conferir: {', '.join(crus)}")
    if perdidos:
        suspeitas.append(f"{len(perdidos)} de {len(arquivos)} scripts sem serviço no caminho ({', '.join(perdidos[:3])}{', ...' * (len(perdidos) > 3)}): não sei onde ficam no jogo, nem se rodam ali" + ("" if projeto else ". No Script Sync, ligue a pasta a um diretório com o nome do serviço, como ReplicatedStorage/"))
    tudo = "\n".join(a.codigo for a in arquivos)
    recibos = [f"{a.nome}:{linha(a.codigo, m.start())}" for a in arquivos for m in re.finditer(r"\.ProcessReceipt\s*=[^=]", a.codigo)]
    if len(recibos) > 1:
        problemas.append(f"ProcessReceipt definido {len(recibos)} vezes ({', '.join(recibos)}): só a última vale")
    if not recibos and "BindReceiptHandler" not in tudo and re.search(r":PromptProductPurchase\s*\(", tudo):
        problemas.append("vende Developer Product sem ProcessReceipt nem BindReceiptHandler: a compra é confirmada sozinha, e o recibo não volta")
    if re.search(r":GetDataStore\s*\(", tudo) and re.search(r":(?:Set|Update|Increment)Async\s*\(", tudo) and "BindToClose" not in tudo:
        falta = "grava em DataStore e não usa BindToClose: quando o servidor fecha, o que ficou na memória some"
        (problemas if "PlayerRemoving" in tudo else suspeitas).append(falta)
    luaurc = next((x / ".luaurc" for x in (projeto or base / "x").parents if (x / ".luaurc").is_file()), None)
    if frouxos and not (luaurc and ler_json(luaurc).get("languageMode") == "strict"):
        suspeitas.append(f"{frouxos} de {len(arquivos)} scripts sem --!strict: neles, o luau-lsp não acusa nome de API inventado")
    return problemas, suspeitas, entradas


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("projeto", nargs="?", default=".", help="pasta do projeto, ou um *.project.json")
    ap.add_argument("--teste", action="store_true", help="roda o autoteste")
    op = ap.parse_args()
    if op.teste:
        return testar()
    raiz = Path(op.projeto).resolve()
    base, total, reprovou = raiz.parent if raiz.is_file() else raiz, 0, False
    try:
        grupos, esquecidos = achar_grupos(raiz) if raiz.exists() else ([], [])
        for projeto, achados in grupos:
            if not achados:
                continue
            total += len(achados)
            problemas, suspeitas, entradas = conferir_grupo(base, projeto, achados)
            reprovou = reprovou or bool(problemas)
            legado = projeto and ler_json(projeto).get("emitLegacyScripts") is not False
            print(f"{len(achados)} scripts, " + (projeto.relative_to(base).as_posix() + (", com scripts legados (emitLegacyScripts ausente ou true)" if legado else ", com emitLegacyScripts false") if projeto else "sem *.project.json: lendo como pasta do Script Sync"))
            print("\n".join([*problemas, *(f"confira: {s}" for s in suspeitas)]) or "nada a apontar no que é texto")
            if entradas:
                print(f"{len(entradas)} entrada(s) do cliente no servidor, para revisar uma a uma: {', '.join(entradas)}")
    except Ilegivel as erro:
        print(erro)
        return 2
    if esquecidos:
        print(f"confira: não li {', '.join(p.relative_to(base).as_posix() for p in esquecidos)}. Se for um lugar do jogo, rode com o caminho dele")
    if not total:
        print(f"{raiz}: nenhum script .luau ou .lua para conferir")
        return 2
    return 1 if reprovou else 0


def testar():
    falhas = []

    def espera(caso, certo):
        if not certo:
            falhas.append(caso)

    def rodar(arquivos, projeto=None, estrito="--!strict\n"):  # a primeira linha é esta: o código dos casos começa na 2
        with tempfile.TemporaryDirectory() as d:
            raiz = Path(d) / "Ação"
            for nome, texto in arquivos.items():
                (raiz / nome).parent.mkdir(parents=True, exist_ok=True)
                (raiz / nome).write_text(estrito * nome.endswith("luau") + texto, encoding="utf-8")
            if projeto is not None:
                (raiz / "default.project.json").write_text(json.dumps(projeto), encoding="utf-8")
            saida, antes = io.StringIO(), sys.argv
            sys.argv = ["conferir_roblox.py", str(raiz)]
            with contextlib.redirect_stdout(saida):
                try:
                    codigo = main()
                except Exception as erro:  # um caso que quebra reprova só ele
                    codigo = repr(erro)
            sys.argv = antes
            return codigo, saida.getvalue()

    arvore = {"$className": "DataModel", "ReplicatedStorage": {"Jogo": {"$path": "comum"}}, "ServerScriptService": {"Jogo": {"$path": "servidor"}},
              "StarterPlayer": {"StarterPlayerScripts": {"$path": "partida"}}}
    novo, legado = {"name": "x", "emitLegacyScripts": False, "tree": arvore}, {"name": "x", "tree": arvore}
    um = lambda nome, texto="return 1": {nome: texto}

    codigo, texto = rodar({"comum/a.client.luau": "print(1)", "servidor/b.server.luau": "print(1)", "comum/c.luau": "return 1"}, novo)
    espera("projeto certo não reclama", codigo == 0 and "3 scripts" in texto and "nada a apontar" in texto)
    codigo, texto = rodar(um("comum/a.client.luau"), legado)
    espera("LocalScript que o Rojo legado põe em ReplicatedStorage nunca roda", codigo == 1 and "a.client.luau: LocalScript em ReplicatedStorage nunca roda" in texto)
    espera("o mesmo arquivo em StarterPlayerScripts roda", rodar(um("partida/a.client.luau"), legado)[0] == 0)
    espera("RunContext Client em StarterPlayerScripts roda duas vezes", "roda duas vezes" in rodar(um("partida/a.client.luau"), novo)[1])
    espera("nome do Script Sync vira ModuleScript no Rojo", "vira ModuleScript" in rodar(um("partida/a.local.luau"), novo)[1])
    espera("script de servidor em lugar replicado entrega o código", "que lê o código" in rodar(um("comum/a.server.luau"), novo)[1] and "nunca roda" in rodar(um("comum/a.server.luau"), legado)[1])
    meta = {"comum/a.server.luau": "print(1)", "comum/a.meta.json": '{"properties": {"RunContext": "Client",}} // legado'}
    espera("RunContext do meta.json vale mais que o nome do arquivo", rodar(meta, legado)[0] == 0)
    espera("script guardado em ServerStorage é só suspeita", rodar({"ServerStorage/a.server.luau": "print(1)"})[0] == 0)
    codigo, texto = rodar({"ServerScriptService/Meu/a.client.luau": "print(1)", "StarterPlayerScripts/b.local.luau": "print(1)", "ReplicatedStorage/c.local.luau": "print(1)"})
    espera("sem projeto do Rojo, vale o nome da pasta", codigo == 1 and "a.client.luau: script de cliente em ServerScriptService" in texto and "b.local" not in texto and "c.local.luau: LocalScript em ReplicatedStorage nunca roda" in texto)

    codigo, texto = rodar(um("Interface/loja.local.luau"))
    espera("Script Sync sem o nome do serviço no caminho avisa que não conferiu o lugar", codigo == 0 and "1 de 1 scripts sem serviço" in texto and "nada a apontar" not in texto)

    lugar = lambda pasta, extra="": json.dumps({"name": pasta, "emitLegacyScripts": False, "tree": {"$className": "DataModel", "ReplicatedStorage": {"$path": pasta}}}) + extra
    codigo, texto = rodar({"game.project.json": lugar("a"), "lobby.project.json": lugar("b"), "a/x.client.luau": "print(1)", "b/y.server.luau": "print(1)"})
    espera("dois projetos na raiz são conferidos, um por um", codigo == 1 and "1 scripts, game.project.json" in texto and "1 scripts, lobby.project.json" in texto and "b/y.server.luau: script de servidor" in texto)
    codigo, texto = rodar({"places/lobby/default.project.json": json.dumps(novo), "places/lobby/comum/a.client.luau": "print(1)", "places/arena/default.project.json": json.dumps(novo), "places/arena/servidor/ReplicatedStorage/a.server.luau": "M.ProcessReceipt = f", "places/lobby/servidor/b.server.luau": "M.ProcessReceipt = f"})
    espera("lugar em subpasta segue o projeto dele, e não vira Script Sync", codigo == 0 and "places/lobby/default.project.json" in texto and "sem *.project.json" not in texto and "definido 2 vezes" not in texto)
    espera("projeto que ficou de fora é dito pelo nome", "não li teste.project.json" in rodar({"teste.project.json": lugar("comum"), "comum/a.luau": "return 1"}, novo)[1])
    lib = {"comum/lib/default.project.json": '{"name": "lib", "tree": {"$path": "src"}}', "comum/lib/demo/a.client.luau": "print(1)", "comum/lib/src/b.luau": "return 1"}
    codigo, texto = rodar(lib, novo)
    espera("biblioteca com projeto próprio entra só com o que o projeto dela inclui", codigo == 0 and "1 scripts" in texto and "não li" not in texto)
    for nome, ruim, onde in (("default.project.json", '{ "name": "x",\n/* dois\n*/ "tree": { ', "linha 3"), ("comum/a.meta.json", "{", "linha 1"), (".luaurc", "oi", "linha 1"), (".luaurc", "[]", "um objeto")):
        codigo, texto = rodar({"default.project.json": json.dumps(novo), "comum/a.client.luau": "print(1)", "comum/b.luau": "return 1", nome: ruim}, estrito="")
        espera("JSON inválido sai com 2 e diz o arquivo e a linha", codigo == 2 and nome.split("/")[-1] + ": JSON inválido" in texto and onde in texto)
    espera("properties nulo no meta.json não derruba", rodar({"comum/a.client.luau": "print(1)", "comum/a.meta.json": '{"properties": null}'}, novo)[0] == 0)

    espera("DataStore no cliente", "DataStoreService não funciona no cliente" in rodar(um("comum/a.client.luau", 'local d = game:GetService("DataStoreService")'), novo)[1])
    espera("palavra em comentário não conta", rodar(um("comum/a.client.luau", "--[[ DataStoreService\nwait() ]] -- wait()\nprint('wait()')"), novo)[1].count("nada a apontar") == 1)
    dado = 'local d = game:GetService("DataStoreService"):GetDataStore("x")\nd:SetAsync("a", 1)\n'
    codigo, texto = rodar(um("servidor/a.luau", dado + "P.PlayerRemoving:Connect(f)"), novo)
    espera("DataStore de jogador sem BindToClose", codigo == 1 and "não usa BindToClose" in texto and "a.luau:3: SetAsync" in texto)
    espera("sem PlayerRemoving, a falta de BindToClose é só suspeita", rodar(um("servidor/a.luau", dado), novo)[0] == 0)
    espera("quem só lê o DataStore não precisa de BindToClose", "BindToClose" not in rodar(um("servidor/a.luau", 'local d = S:GetDataStore("x")\nprint(d:GetAsync("a"))'), novo)[1])
    codigo, texto = rodar(um("servidor/a.luau", "d:UpdateAsync('a', function(v)\n\tlocal x = if v then 1 else 2\n\ttask.wait(1)\n\treturn x\nend)"), novo)
    espera("espera dentro de UpdateAsync", codigo == 1 and "a.luau:2: a função de UpdateAsync espera" in texto)
    espera("espera depois de UpdateAsync é normal", rodar(um("servidor/a.luau", "d:UpdateAsync('a', function(v)\n\treturn v\nend)\ntask.wait(1)"), novo)[0] == 0)

    codigo, texto = rodar(um("servidor/a.luau", "M:PromptProductPurchase(p, 1)"), novo)
    espera("produto vendido sem ProcessReceipt", codigo == 1 and "confirmada sozinha" in texto)
    codigo, texto = rodar({"servidor/a.luau": "M.ProcessReceipt = function() return P.PurchaseGranted end", "servidor/b.luau": "M.ProcessReceipt = f"}, novo)
    espera("dois ProcessReceipt", codigo == 1 and "definido 2 vezes" in texto and "sem olhar PurchaseId" in texto)
    espera("módulo de fora pelo número", "require(123)" in rodar(um("servidor/a.luau", "require(123)"), novo)[1])

    remoto = "r.OnServerEvent:Connect(function(jogador, n)\n\t{}\nend)\nlocal t = type(1)"
    codigo, texto = rodar(um("servidor/a.luau", remoto.format("dar(jogador, n)")), novo)
    espera("argumento do cliente sem conferir", codigo == 0 and "a.luau:2: OnServerEvent usa o que o cliente mandou sem conferir: n" in texto and "1 entrada(s)" in texto)
    codigo, texto = rodar(um("servidor/a.luau", remoto.format('if type(n) ~= "number" then return end\n\tfor i = 1, n do dar(jogador) end')), novo)
    espera("argumento conferido só entra na lista", "mandou" not in texto and "a.luau:2 OnServerEvent" in texto)
    codigo, texto = rodar(um("servidor/a.luau", "r.OnServerEvent:Connect(function(j, acao, n)\n\tif acao == 'abrir' then dar(n) end\nend)"), novo)
    espera("conferir um argumento não vale pelos outros", "sem conferir: n\n" in texto)
    cru = lambda corpo, sinal="(j, n)": "mandou sem conferir" in rodar(um("servidor/a.luau", f"r.OnServerEvent:Connect(function{sinal}\n\t{corpo}\nend)"), novo)[1]
    espera("tonumber não é conferência: NaN passa", cru("j.leaderstats.Coins.Value += tonumber(n)"))
    espera("comparar com nil não é conferência", cru("if n == nil then return end\n\tdar(j, n)") and cru("if nil ~= n then dar(j, n) end"))
    espera("número conferido depois do tonumber conta", not cru("local q = tonumber(n)\n\tif q and q >= 1 and q <= 9 and q % 1 == 0 then dar(j, q) end"))
    espera("argumentos em ... também são lidos", cru("dar(j, ...)", "(j, ...)") and cru("local acao, n = ...\n\tif acao == 'x' then dar(n) end", "(j, ...)") and not cru("if validar(...) then dar(j, ...) end", "(j, ...)"))
    espera("nome dado a ... vale como argumento", not cru("local q = ...\n\tif typeof(q) == 'Instance' then dar(j, q) end", "(j, ...)"))
    espera("função com nome também é lida", "mandou" in rodar(um("servidor/a.luau", "local function f(j: Player, n: number)\n\tdar(n)\nend\nr.OnServerInvoke = f"), novo)[1])
    codigo, texto = rodar(um("servidor/a.luau", "r:InvokeClient(j)"), novo)
    espera("InvokeClient é suspeita, e não erro", codigo == 0 and "InvokeClient prende" in texto)
    espera("script sem --!strict é avisado uma vez", "1 de 1 scripts sem --!strict" in rodar(um("servidor/a.luau"), novo, "-- meu\n")[1])
    codigo, texto = rodar({"leia.txt": "nada"})
    espera("sem scripts, sai com 2", codigo == 2)

    print("\n".join(f"FALHA: {f}" for f in falhas) or "autoteste OK")
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
