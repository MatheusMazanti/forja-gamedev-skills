#!/usr/bin/env python3
"""Confere um projeto de Godot 4 com C#: acha o que compila, ou nem é compilado, e falha calado.

Uso: python3 conferir_csharp.py <pasta do project.godot>     rode depois do "dotnet build" e antes de abrir o jogo
     python3 conferir_csharp.py --teste

ERRO: o jogo roda código velho, não acha a classe, é exportado sem o C#, ou a cena guarda propriedade, método ou sinal
      que a classe não tem. Sai com 1.
AVISO: lixo por quadro, sinal que ninguém desliga, nome que a engine não reconhece. Não muda o código de saída.
O lixo é procurado no _Process, no _PhysicsProcess e nos métodos do mesmo arquivo que eles chamam fora de um if, ou
passando o delta. O resto só o medidor vê. Lê só texto: não precisa do Godot nem do .NET.
"""
import os
import re
import sys
import tempfile
from pathlib import Path

TOKENS = re.compile(r'//[^\n]*|/\*.*?\*/|"""(?:.*?)"""|@"(?:[^"]|"")*"|"(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\])+\'', re.S)
ARGS = r"\((?:[^()]|\([^()]*\))*\)"
METODO = re.compile(rf"[\w>\]?]\s+(\w+)\s*{ARGS}\s*(\{{|=>)")
POR_QUADRO = re.compile(r"\boverride\s+(?:async\s+)?void\s+_(?:Physics)?Process\s*\([^)]*\)\s*(\{|=>)")
LIXO = [(r'\bInput\.\w+\(\s*"', "texto vira StringName a cada chamada: guarde em static readonly StringName"),
        (r'\bGetNode(?:OrNull)?(?:<[^>()]+>)?\(\s*"', "texto vira NodePath a cada chamada: busque o nó no _Ready"),
        (r"\b(?:GetChildren|GetNodesInGroup)\(", "cria uma coleção a cada chamada: guarde a lista, ou use GetChild(i)"),
        (r'\bEmitSignal\(\s*"', "use SignalName.OSinal em vez de texto"),
        (r"\.(?:Where|Select|OrderBy|ToList|ToArray|Any|First|FirstOrDefault)\(", "LINQ aloca: troque por um for"),
        (r"\bnew\s+(?:List|Dictionary|HashSet|Queue|Stack)<", "crie a coleção uma vez e use Clear()"),
        (r'\$"', "monte o texto só quando o valor mudar"),
        (r'\bName\s*[!=]=\s*"', "compare por grupo, tipo ou referência, e não pelo nome")]


def ler(p):
    """O compilador aceita .cs em UTF-16 e em Windows-1252, e a conferência também precisa aceitar."""
    b = p.read_bytes()
    if b[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return b.decode("utf-16", errors="replace").replace("\r\n", "\n")
    try:
        return b.decode("utf-8-sig").replace("\r\n", "\n")
    except UnicodeDecodeError:
        return b.decode("cp1252", errors="replace").replace("\r\n", "\n")


def sem_comentario(texto, sem_texto=False):
    """Troca comentários por espaços, sem mudar a posição de nada. Com sem_texto, apaga também o que está entre aspas."""
    def trocar(m):
        t = m.group()
        return re.sub(r"[^\n]", " ", t) if t.startswith("/") or sem_texto else t
    return TOKENS.sub(trocar, texto)


def corpo(limpo, inicio):
    """Do '{' ou '=>' até o fim do método, contado no texto sem comentários e sem aspas."""
    if limpo[inicio] != "{":
        return inicio, limpo.find(";", inicio) + 1
    fundo = 0
    for i in range(inicio, len(limpo)):
        fundo += {"{": 1, "}": -1}.get(limpo[i], 0)
        if fundo == 0:
            return inicio, i + 1
    return inicio, len(limpo)


def secao(projeto, nome):
    m = re.search(rf"^\[{nome}\]\s*$(.*?)(?=^\[|\Z)", projeto, re.S | re.M)
    return m.group(1) if m else ""


def ajuste(projeto, onde, chave):
    m = re.search(rf'^{re.escape(chave)}=(.*)$', secao(projeto, onde), re.M)
    return m.group(1).strip().strip('"') if m else ""


def casa(caminho, padrao):
    """O curinga do MSBuild: ** é qualquer pasta, ou nenhuma, e * não passa de uma barra."""
    trocas = {"**/": "(?:.*/)?", "**": ".*", "*": "[^/]*", "?": "[^/]"}
    regra = "".join(trocas.get(x) or re.escape(x) for x in re.split(r"(\*\*/|\*\*|\*|\?)", padrao.strip().replace("\\", "/")))
    return re.fullmatch(regra, caminho) is not None


def conferir_cenas(raiz, fontes, uids):
    """Compara os nomes gravados nas cenas com os da classe. Devolve os erros, {.cs: quem usa} e a função que dá os .cs de uma cena."""
    erros, usados, cenas, classes, nomes = {}, {}, {}, {}, {}
    for t in fontes.values():
        limpo = sem_comentario(t, sem_texto=True)
        for m in re.finditer(r"\bclass\s+(\w+)([^{;]*)\{", limpo):
            a, b = corpo(limpo, m.end() - 1)
            base = re.search(r":\s*(?:\w+\.)*(\w+)", m.group(2))
            classes.setdefault(m.group(1), []).append((base and base.group(1), limpo[a:b]))  # uma partial tem vários pedaços

    def texto(classe, vistas=()):
        return "".join(t + texto(base, (*vistas, classe)) for base, t in classes.get(classe, []) if classe not in vistas)

    def da_classe(cs):
        """O texto da classe, com o das bases em C#, e os nomes que ela dá à engine: [Export], sinais e métodos."""
        if cs not in nomes:
            t = texto(Path(cs).stem)
            exportados = []
            for decl in re.findall(r"\[\s*Export\b[^\]]*\](?:\s*\[[^\]]*\])*([^{=;]+)", t):
                while decl != (decl := re.sub(r"<[^<>]*>", "", decl)):
                    pass
                exportados += re.findall(r"(\w+)\s*(?:,|$)", decl)
            nomes[cs] = t, exportados, re.findall(r"\bdelegate\s+void\s+(\w+)EventHandler\b", t), [m.group(1) for m in METODO.finditer(t)]
        return nomes[cs]

    def atributo(cabecalho, nome):
        m = re.search(rf'\b{nome}=(?:ExtResource\()?"([^"]*)"', cabecalho)
        return m and m.group(1)

    def secoes(r):
        """Tipo, cabeçalho, corpo, caminho do nó, script do corpo e cena instanciada."""
        externos = {}
        for bloco in re.split(r"^(?=\[\w)", ler(raiz / r), flags=re.M)[1:]:
            cabecalho, _, dentro = bloco.partition("\n")
            if cabecalho.startswith("[ext_resource"):
                escrito = (atributo(cabecalho, "path") or "").removeprefix("res://")
                alvo = uids.get(atributo(cabecalho, "uid")) or escrito
                if escrito in fontes and not alvo.endswith(".cs"):
                    erros[f"{r}: o uid é de {alvo}, e vale mais que o caminho {escrito}. A cena roda o script antigo: apague o uid da linha"] = True
                externos[atributo(cabecalho, "id")] = alvo
                if alvo.endswith(".cs"):
                    usados.setdefault(alvo, r)
            pai, nome = atributo(cabecalho, "parent"), atributo(cabecalho, "name")
            script = re.search(r'^script = ExtResource\("([^"]+)"\)', dentro, re.M)
            yield (re.match(r"\[(\w+)", cabecalho).group(1), cabecalho, dentro, "." if pai is None else nome if pai == "." else f"{pai}/{nome}",
                   script and externos.get(script.group(1)), externos.get(atributo(cabecalho, "instance")))

    def nos(r):
        """{caminho do nó: script}, contando os nós que vêm das cenas instanciadas."""
        if r not in cenas:
            cenas[r] = {}
            for tipo, _, _, no, script, outra in secoes(r) if r.endswith(".tscn") and (raiz / r).is_file() else []:
                if tipo == "node":
                    for sub, cs in nos(outra).items() if outra else []:
                        cenas[r]["/".join(x for x in (no, sub) if x != ".") or "."] = cs
                    if script:
                        cenas[r][no] = script
        return cenas[r]

    def acusar(r, cs, o_que, nome, existem, so_da_classe, efeito):
        """snake_case com par na classe ficou do GDScript. Sem par, o nome pode ser da engine: só acusa se ele não puder."""
        par = next((x for x in existem if x.replace("_", "").lower() == nome.replace("_", "").lower()), None)
        if nome not in existem and (par or so_da_classe):
            erros[f"{r}: {o_que} {nome} não existe em {cs}{f' (existe {par})' if par else ''}: {efeito}"] = True

    for p in sorted([*raiz.rglob("*.tscn"), *raiz.rglob("*.tres")]):
        r = p.relative_to(raiz).as_posix()
        if not p.is_file() or re.search(r"(?:^|/)\.[^/]+/", r):
            continue
        for tipo, cabecalho, dentro, no, script, _ in secoes(r):
            cs = nos(r).get(no) if tipo == "node" else script
            t, exportados, _, _ = da_classe(cs) if cs in fontes else ("", [], [], [])
            if t and "_GetPropertyList" not in t:
                for nome in re.findall(r"^([A-Za-z_]\w*) = ", re.sub(r'"(?:\\.|[^"\\])*"', '""', dentro), re.M):
                    acusar(r, cs, "a propriedade", nome, exportados, nome[0].isupper() and not re.search(rf"\b{nome}\b", t), "o valor do Inspector é ignorado")
            if tipo == "connection":
                de, para, sinal, metodo = (atributo(cabecalho, x) or "?" for x in ("from", "to", "signal", "method"))
                de, para = nos(r).get(de), nos(r).get(para)
                if de in fontes and da_classe(de)[0]:
                    acusar(r, de, "o sinal", sinal, da_classe(de)[2], sinal[0].isupper(), "a ligação falha")
                if para in fontes and da_classe(para)[0]:
                    acusar(r, para, "o método", metodo, da_classe(para)[3], metodo[0].isupper() or metodo[0] == "_", f"o sinal {sinal} não chega")
    return list(erros), usados, nos


def conferir(raiz):
    raiz, erros, avisos = Path(raiz), [], []
    projeto = ler(raiz / "project.godot")
    nome = ajuste(projeto, "dotnet", "project/assembly_name") or re.sub(r'[:*?"<>|/\\;\'=,]', "-", ajuste(projeto, "application", "config/name"))
    csproj = raiz / f"{nome}.csproj"
    if not csproj.is_file():
        outros = ", ".join(sorted(x.name for x in raiz.glob("*.csproj"))) or "nenhum"
        return [f"o Godot procura {csproj.name} ao lado do project.godot, e existe {outros}. Renomeie, ou ajuste project/assembly_name na seção [dotnet]"], avisos
    texto = ler(csproj)
    fora = [x for v in re.findall(r'<Compile\s+Remove="([^"]+)"|<DefaultItemExcludes>([^<]+)', texto) for x in "".join(v).split(";")]
    fora_do_jogo = lambda p: any(casa(p, x) for x in fora)

    # Versões: o SDK do Godot no csproj, a versão do projeto e o .NET mínimo.
    sdk = re.search(r'Sdk="Godot\.NET\.Sdk/(\d+)\.(\d+)', texto)
    versao = re.search(r'config/features=.*?"(\d+)\.(\d+)"', projeto)
    if not sdk:
        erros.append(f'{csproj.name}: a primeira linha precisa ser <Project Sdk="Godot.NET.Sdk/4.8.0">, com a versão do seu Godot')
    elif versao and sdk.groups() != versao.groups():
        avisos.append(f"{csproj.name}: Godot.NET.Sdk {'.'.join(sdk.groups())} em projeto do Godot {'.'.join(versao.groups())}. O dotnet build usa a API da outra versão")
    alvo = re.search(r"<TargetFramework>net(\d+)\.0", texto)
    if sdk and alvo and tuple(map(int, sdk.groups())) >= (4, 8) and int(alvo.group(1)) < 10:
        erros.append(f"{csproj.name}: TargetFramework net{alvo.group(1)}.0, e o Godot 4.8 exige net10.0")

    # Sem solução que cite o projeto, a exportação termina com código 0 e sem o C# dentro.
    pasta = raiz / ajuste(projeto, "dotnet", "project/solution_directory").removeprefix("res://")
    solucoes = sorted([*pasta.glob("*.sln"), *pasta.glob("*.slnx")])
    citam = [x for x in solucoes if csproj.name in ler(x)]
    if len(citam) > 1:
        # A engine reclama das duas e fica com <nome>.sln, exista ele ou não.
        lista, serve = " e ".join(x.name for x in citam), pasta / f"{nome}.sln" in citam
        (avisos if serve else erros).append(f"{lista} citam {csproj.name}: a exportação " + (f"usa {nome}.sln" if serve else f"procura {nome}.sln e sai sem o C#, com código 0") + ". Apague a solução que sobrou")
    elif not citam:
        achado = "a solução está vazia e não cita" if solucoes else "nenhum .sln ou .slnx cita"
        erros.append(f'{achado} {csproj.name}: a exportação sai sem o C# e com código 0 (dotnet new sln, depois dotnet sln add "{csproj.name}")')

    fontes = {}
    for p in sorted(raiz.rglob("*.cs")):
        r = p.relative_to(raiz).as_posix()
        if p.is_file() and not re.search(r"(?:^|/)(?:\.[^/]+|bin|obj)/", r) and not fora_do_jogo(r):
            fontes[r] = sem_comentario(ler(p))
    for p in sorted(raiz.rglob("*.csproj")):
        r = p.relative_to(raiz).as_posix()
        if p != csproj and not fora_do_jogo(r) and any(x.startswith(r.rpartition("/")[0] + "/") for x in fontes):
            erros.append(f'{r}: o jogo também compila esta pasta. Ponha <Compile Remove="{r.rpartition("/")[0]}/**" /> em {csproj.name}')

    # O jogo abre a DLL que existir. Editar o .cs e rodar sem compilar mostra o comportamento antigo.
    dll = raiz / ".godot/mono/temp/bin/Debug" / f"{nome}.dll"
    novos = [r for r in [*fontes, csproj.name] if not dll.is_file() or (raiz / r).stat().st_mtime > dll.stat().st_mtime]
    if novos:
        estado = "mudou depois da última compilação: " + ", ".join(novos[:3]) if dll.is_file() else "não foi compilado"
        erros.append(f'{estado}: rode dotnet build "{csproj.name}"')

    # A engine acha a classe pelo nome do arquivo, com maiúsculas e tudo.
    uids = {ler(p).strip(): p.relative_to(raiz).as_posix()[:-4] for p in raiz.rglob("*.uid") if p.is_file()}
    autoloads = [uids.get(x) or x.removeprefix("res://") for x in re.findall(r'^[^\n=]+="\*?((?:res|uid)://[^"]+)"', secao(projeto, "autoload"), re.M)]
    erros_da_cena, usados, nos = conferir_cenas(raiz, fontes, uids)
    for r, onde in sorted({**usados, **{x: "project.godot" for x in autoloads if x.endswith(".cs")}}.items()):
        classe = Path(r).stem
        if r not in fontes:
            erros.append(f"{onde} usa {r}, que não existe ou está fora do {csproj.name}")
        elif not re.search(rf"\bclass\s+{re.escape(classe)}\b", fontes[r]):
            erros.append(f"{r} não tem uma classe chamada {classe}: o nó de {onde} fica sem script")
    erros += erros_da_cena
    presets = raiz / "export_presets.cfg"
    if fontes and presets.is_file() and re.search(r'^platform="Web"', ler(presets), re.M):
        erros.append("export_presets.cfg tem um alvo Web: projeto de Godot 4 com C# não exporta para o navegador")

    # Avisos, com arquivo e linha. O mesmo conselho no mesmo arquivo vira uma linha só.
    achados = {}
    tudo = "\n".join(fontes.values())
    sinais = set(re.findall(r"\bdelegate\s+void\s+(\w+)EventHandler\b", tudo))
    membros = set(re.findall(r"\b(?:public|private|protected|internal)\b[^;={(\n]*?\b([A-Z]\w*)\s*(?:\(|\{|=|;)", tudo))
    dos_autoloads = [y for x in autoloads for y in (nos(x).values() if x.endswith(".tscn") else [x])]
    cultura = any("DefaultThreadCurrentCulture" in fontes.get(x, "") for x in dos_autoloads)
    for r, t in fontes.items():
        def avisar(i, conselho):
            linhas = achados.setdefault((r, conselho), [])
            if (n := t.count("\n", 0, i) + 1) not in linhas:
                linhas.append(n)
        limpo = sem_comentario(t, sem_texto=True)
        metodos = {m.group(1): m.start(2) for m in METODO.finditer(limpo)}
        por_quadro = [m.start(1) for m in POR_QUADRO.finditer(limpo)]
        for inicio in por_quadro:  # a lista cresce enquanto anda
            a, b = corpo(limpo, inicio)
            for padrao, conselho in LIXO:
                for x in re.finditer(padrao, t[a:b]):
                    avisar(a + x.start(), f"lixo por quadro: {conselho}")
            for x in re.finditer(rf"(?<![\w.])(?:this\.)?(\w+)\s*({ARGS})", limpo[a:b]):
                antes = limpo[a:a + x.start()]
                talvez = antes.count("{") - antes.count("}") > 1 or re.search(r"\b(?:if|else|switch|while|case)\b|\?|&&|\|\|", re.split(r"[;{}]", antes)[-1])
                destino = metodos.get(x.group(1))
                if destino and destino not in por_quadro and (not talvez or re.search(r"\b(?:delta|dt)\b", x.group(2))):
                    por_quadro.append(destino)
        for m in re.finditer(r"-=\s*(?:async\s*)?(?:(?:\([^()]*\)|\w+)\s*=>|delegate\b)", limpo):
            avisar(m.start(), "-= com lambda não desliga nada, porque cria outra: guarde a primeira em um campo")
        for m in re.finditer(r"\.(\w+)\s*\+=", limpo):
            if m.group(1) in sinais and not re.search(rf"\.{m.group(1)}\s*-=", limpo):
                avisar(m.start(), f"{m.group(1)} é sinal feito em C#: sem -= no _ExitTree, quem morrer antes continua recebendo")
        for m in re.finditer(r'\b(Get|Set|Call|CallDeferred|SetDeferred|Connect|HasMethod)\(\s*"([A-Z]\w*)"', t):
            if m.group(2) not in membros and m.group(2) not in sinais:
                avisar(m.start(), f'{m.group(1)}("{m.group(2)}"): nome da engine em texto é snake_case. Use PropertyName, MethodName ou SignalName')
        for m in re.finditer(r"\b(?:float|double|decimal)\.(?:Try)?Parse\((?![^;]*Culture)", t) if not cultura else []:
            avisar(m.start(), 'em sistema em português, isto lê "1.5" como 15: fixe a cultura no primeiro autoload')
    return erros, avisos + [f"{r}:{','.join(map(str, sorted(n)))} {conselho}" for (r, conselho), n in achados.items()]


def testar():
    boa = {"project.godot": '[application]\nconfig/name="Jogo"\nconfig/features=PackedStringArray("4.8", "C#")\n[autoload]\nPlacar="*res://Placar.cs"\n',
           "Jogo.csproj": '<Project Sdk="Godot.NET.Sdk/4.8.0"><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup><ItemGroup><Compile Remove="testes/**" /></ItemGroup></Project>',
           "Jogo.slnx": '<Solution><Project Path="Jogo.csproj" /></Solution>', "testes/testes.csproj": "<Project />", "testes/T.cs": "class T {}",
           "Placar.cs": "public partial class Placar : Node {\n [Signal] public delegate void MudouEventHandler();\n /* class Outro */ }",
           "Nave.cs": 'public partial class Nave : Node {\n Placar _p;\n void _EnterTree() => _p.Mudou += Ver;\n void _ExitTree() => _p.Mudou -= Ver;\n'
                      ' public override void _Ready() { GetNode<Node>("A"); }\n public override void _Process(double d) { Input.IsActionPressed(Pular); // GetNode("B")\n }\n void Ver() { Set("Vida", 1); } public int Vida; }',
           "Heroi.cs": 'public abstract partial class Corpo : Area2D { [Export(PropertyHint.Range, "0,9")] public float Peso { get; set; } }\n'
                       "public partial class Heroi : Corpo {\n [Signal] public delegate void MorreuEventHandler(int p);\n [Export] public Godot.Collections.Array<int> Mapa { get; set; } = [];\n"
                       " [Export] public float Velocidade { get; set; } = 200f;\n private void AoTempo() { Position = p; float velocidade = Velocidade; }\n async void AoMorrer(int p = (3)) => await X(); }",
           "heroi.tscn": '[gd_scene format=3]\n[ext_resource type="Script" path="res://Heroi.cs" id="1"]\n\n[node name="Heroi" type="Area2D"]\nposition = Vector2(1, 2)\nscript = ExtResource("1")\n'
                         'Velocidade = 350.0\nPeso = 2.0\n\n[node name="Tempo" type="Timer" parent="."]\n\n[connection signal="timeout" from="Tempo" to="." method="AoTempo"]\n'
                         '[connection signal="Morreu" from="." to="." method="AoMorrer"]\n[connection signal="tree_exited" from="Tempo" to="." method="queue_free"]\n',
           "fase.tscn": '[gd_scene format=3]\n[ext_resource type="PackedScene" path="res://heroi.tscn" id="7"]\n\n[node name="Fase" type="Node"]\n\n[node name="Heroi" parent="." instance=ExtResource("7")]\nVelocidade = 90.0\n',
           ".godot/mono/temp/bin/Debug/Jogo.dll": "", ".godot/mono/temp/obj/Gerado.cs": "class X {}", "Pasta.cs/leia.txt": ""}

    def rodar(**mudar):
        with tempfile.TemporaryDirectory() as tmp:
            for n, t in {**boa, **mudar.get("arquivos", {})}.items():
                if t is not None:
                    (Path(tmp) / n).parent.mkdir(parents=True, exist_ok=True)
                    (Path(tmp) / n).write_bytes(t if isinstance(t, bytes) else t.encode())
                    os.utime(Path(tmp) / n, (2000, 2000) if n.endswith(".dll") else (1000, 1000))
            for n in mudar.get("tocar", []):
                os.utime(Path(tmp) / n, (3000, 3000))
            return conferir(tmp)

    def certo(caso, **mudar):
        try:
            veio = rodar(**mudar)
        except (OSError, UnicodeError) as e:
            veio = e
        assert veio == ([], []), f"{caso}: {veio}"

    certo("o projeto certo foi reprovado")
    for modo in ("**/testes/**", "testes/**/*.cs", "testes\\**"):
        certo(f"não entendeu o Remove de {modo}", arquivos={"Jogo.csproj": boa["Jogo.csproj"].replace("testes/**", modo)})
    certo("não entendeu o DefaultItemExcludes", arquivos={"Jogo.csproj": boa["Jogo.csproj"].replace("</PropertyGroup>", "<DefaultItemExcludes>$(DefaultItemExcludes);testes/**</DefaultItemExcludes></PropertyGroup>").replace("Remove=", "X=")})
    certo("não leu .cs em Windows-1252", arquivos={"Placar.cs": ("// Dano máximo\n" + boa["Placar.cs"]).encode("cp1252")})
    certo("não leu .cs em UTF-16", arquivos={"Placar.cs": boa["Placar.cs"].encode("utf-16")})

    def erro(trecho, **mudar):
        erros, _ = rodar(**mudar)
        assert len(erros) == 1 and trecho in erros[0], f"esperava só o erro '{trecho}', e veio {erros}"

    def aviso(trecho, codigo, mais={}):
        erros, avisos = rodar(arquivos={"Nave.cs": "public partial class Nave : Node {\n" + codigo + "\n}", **mais})
        assert not erros and len(avisos) == 1 and trecho in avisos[0], f"esperava só o aviso '{trecho}', e veio {erros + avisos}"

    erro("não foi compilado", arquivos={".godot/mono/temp/bin/Debug/Jogo.dll": None})
    erro("mudou depois da última compilação: Nave.cs", tocar=["Nave.cs"])
    erro("existe Outro.csproj", arquivos={"Jogo.csproj": None, "Outro.csproj": boa["Jogo.csproj"]})
    erro("nenhum .sln ou .slnx cita", arquivos={"Jogo.slnx": None})
    erro("a solução está vazia", arquivos={"Jogo.slnx": "<Solution />"})
    erro("mudou depois da última compilação: Jogo.csproj", tocar=["Jogo.csproj"])
    erro("A.slnx e B.slnx citam Jogo.csproj: a exportação procura Jogo.sln", arquivos={"Jogo.slnx": None, "A.slnx": boa["Jogo.slnx"], "B.slnx": boa["Jogo.slnx"]})
    duas = rodar(arquivos={"Jogo.sln": '"Jogo", "Jogo.csproj"'})
    assert not duas[0] and "a exportação usa Jogo.sln" in duas[1][0], f"errou o caso de duas soluções: {duas}"
    erro("exige net10.0", arquivos={"Jogo.csproj": boa["Jogo.csproj"].replace("net10.0", "net8.0")})
    erro("o jogo também compila esta pasta", arquivos={"Jogo.csproj": boa["Jogo.csproj"].replace("testes/**", "nada/**")})
    erro("não tem uma classe chamada placar", arquivos={"project.godot": boa["project.godot"].replace("Placar.cs", "placar.cs"), "placar.cs": boa["Placar.cs"], "Placar.cs": None})
    erro("não tem uma classe chamada Som", arquivos={"project.godot": boa["project.godot"] + 'Som="*uid://abc"\n', "Som.cs": "class Sons : Node { }", "Som.cs.uid": "uid://abc\n"})
    for r, de, para, frase in [("heroi.tscn", "Velocidade =", "velocidade =", "a propriedade velocidade não existe em Heroi.cs (existe Velocidade)"),
                               ("heroi.tscn", "Peso =", "Massa =", "a propriedade Massa não existe em Heroi.cs"), ("heroi.tscn", "Peso =", "peso =", "(existe Peso)"),
                               ("fase.tscn", "Velocidade =", "velocidade =", "fase.tscn: a propriedade velocidade não existe em Heroi.cs"),
                               ("heroi.tscn", '"AoTempo"', '"_ao_tempo"', "o método _ao_tempo não existe em Heroi.cs (existe AoTempo): o sinal timeout não chega"),
                               ("heroi.tscn", '"AoTempo"', '"_no_tempo"', "o método _no_tempo não existe em Heroi.cs"),
                               ("heroi.tscn", '"Morreu"', '"morreu"', "o sinal morreu não existe em Heroi.cs (existe Morreu)")]:
        erro(frase, arquivos={r: boa[r].replace(de, para)})
    erro("heroi.tscn: o uid é de heroi.gd, e vale mais que o caminho Heroi.cs", arquivos={"heroi.gd.uid": "uid://velho\n", "heroi.tscn": boa["heroi.tscn"].replace("path=", 'uid="uid://velho" path=')})
    erro("que não existe", arquivos={"cena.tscn": '[ext_resource type="Script" path="res://Sumiu.cs" id="1"]'})
    erro("não exporta para o navegador", arquivos={"export_presets.cfg": '[preset.0]\nplatform="Web"\n'})
    antigo = rodar(arquivos={"Jogo.csproj": boa["Jogo.csproj"].replace("4.8.0", "4.7.2")})
    assert not antigo[0] and "Sdk 4.7 em projeto do Godot 4.8" in antigo[1][0], f"não viu o SDK de outra versão: {antigo}"
    aviso("Nave.cs:3,4 lixo por quadro: texto vira StringName", '\n public override void _PhysicsProcess(double d) { if (Input.IsActionPressed("a")) { }\n Input.IsActionPressed("b"); }')
    aviso("busque o nó no _Ready", ' public override void _Process(double d) => GetNode<Node3D>("Arma").Show();')
    aviso("Nave.cs:2 lixo por quadro: LINQ aloca", " public override void _Process(double d) { var x = lista.Where(a => a > 1); }\n void F() { y.ToList(); }")
    aviso("Nave.cs:3 lixo por quadro: texto vira StringName", ' public override async void _Process(double d) { Mover((float)d); if (mudou) Pular(); }\n void Mover(float x) { Input.IsActionPressed("a"); }\n void Pular() { Input.IsActionPressed("b"); }')
    aviso("Nave.cs:3 lixo por quadro: texto vira NodePath", ' public override void _PhysicsProcess(double delta) { switch (e) { case 1: Andar(delta); break; } }\n void Andar(double delta) => GetNode<Node>("A");')
    aviso("-= com lambda não desliga nada", " void F() { t.Timeout += () => G(); t.Timeout -= () => G(); }")
    aviso("Mudou é sinal feito em C#", " void _Ready() { p.Mudou += Ver; }")
    aviso("snake_case", ' void F() { Position = p; no.Set("Position", 1); }')
    aviso('lê "1.5" como 15', " float F(string s) => float.Parse(s);")
    cultura = "class Cultura : Node { Cultura() { CultureInfo.DefaultThreadCurrentCulture = x; } }"
    aviso('lê "1.5" como 15', " float F(string s) => float.Parse(s);", {"Cultura.cs": cultura})  # existe, e ninguém registrou
    certo("avisou de cultura em projeto que já fixou a dela", arquivos={"Cultura.cs": cultura, "Nave.cs": "class Nave { float F(string s) => float.Parse(s); }",
          "project.godot": boa["project.godot"] + 'Cultura="*res://Cultura.cs"\n'})
    print("ok: 21 erros, 12 avisos e 8 projetos certos conferidos")


def main():
    if len(sys.argv) != 2 or sys.argv[1] in ("-h", "--help"):
        print(__doc__)
        return 0 if sys.argv[1:] in (["-h"], ["--help"]) else 2
    if sys.argv[1] == "--teste":
        return testar()
    if not (Path(sys.argv[1]) / "project.godot").is_file():
        print(f"ERRO  {sys.argv[1]} não tem project.godot")
        return 2
    erros, avisos = conferir(sys.argv[1])
    print("\n".join([f"ERRO   {x}" for x in erros] + [f"AVISO  {x}" for x in avisos] + [f"{len(erros)} erro(s), {len(avisos)} aviso(s)"]))
    return 1 if erros else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
