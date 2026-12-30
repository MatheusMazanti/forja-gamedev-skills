#!/usr/bin/env python3
"""Confere um projeto de Godot 4 com C#: acha o que compila, ou nem é compilado, e falha calado.

Uso: python3 conferir_csharp.py <pasta do project.godot>     rode depois do "dotnet build" e antes de abrir o jogo
     python3 conferir_csharp.py --teste

ERRO: o jogo roda código velho, não acha a classe ou é exportado sem o C#. Sai com 1.
AVISO: lixo por quadro, sinal que ninguém desliga, nome que a engine não reconhece. Não muda o código de saída.
Lê só texto: não precisa do Godot nem do .NET.
"""
import os
import re
import sys
import tempfile
from fnmatch import fnmatch
from pathlib import Path

TOKENS = re.compile(r'//[^\n]*|/\*.*?\*/|"""(?:.*?)"""|@"(?:[^"]|"")*"|"(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\])+\'', re.S)
POR_QUADRO = re.compile(r"override\s+void\s+_(?:Physics)?Process\s*\([^)]*\)\s*(\{|=>)")
LIXO = [(r'\bInput\.\w+\(\s*"', "texto vira StringName a cada chamada: guarde em static readonly StringName"),
        (r'\bGetNode(?:OrNull)?(?:<[^>()]+>)?\(\s*"', "texto vira NodePath a cada chamada: busque o nó no _Ready"),
        (r"\b(?:GetChildren|GetNodesInGroup)\(", "cria uma coleção a cada chamada: guarde a lista, ou use GetChild(i)"),
        (r'\bEmitSignal\(\s*"', "use SignalName.OSinal em vez de texto"),
        (r"\.(?:Where|Select|OrderBy|ToList|ToArray|Any|First|FirstOrDefault)\(", "LINQ aloca: troque por um for"),
        (r"\bnew\s+(?:List|Dictionary|HashSet|Queue|Stack)<", "crie a coleção uma vez e use Clear()"),
        (r'\$"', "monte o texto só quando o valor mudar"),
        (r'\bName\s*[!=]=\s*"', "compare por grupo, tipo ou referência, e não pelo nome")]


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


def ajuste(projeto, secao, chave):
    m = re.search(rf"^\[{secao}\]\s*$(.*?)(?=^\[|\Z)", projeto, re.S | re.M)
    m = m and re.search(rf'^{re.escape(chave)}=(.*)$', m.group(1), re.M)
    return m.group(1).strip().strip('"') if m else ""


def conferir(raiz):
    raiz, erros, avisos = Path(raiz), [], []
    projeto = (raiz / "project.godot").read_text(encoding="utf-8")
    nome = ajuste(projeto, "dotnet", "project/assembly_name") or re.sub(r'[:*?"<>|/\\;\'=,]', "-", ajuste(projeto, "application", "config/name"))
    csproj = raiz / f"{nome}.csproj"
    if not csproj.is_file():
        outros = ", ".join(sorted(x.name for x in raiz.glob("*.csproj"))) or "nenhum"
        return [f"o Godot procura {csproj.name} ao lado do project.godot, e existe {outros}. Renomeie, ou ajuste project/assembly_name na seção [dotnet]"], avisos
    texto = csproj.read_text(encoding="utf-8-sig")
    fora = [x for v in re.findall(r'<Compile\s+Remove="([^"]+)"', texto) for x in v.replace("\\", "/").split(";")]
    fora_do_jogo = lambda p: any(fnmatch(p, x.replace("**", "*")) for x in fora)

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
    citam = [x for x in solucoes if csproj.name in x.read_text(encoding="utf-8-sig")]
    if len(citam) != 1:
        achado = "mais de uma solução cita" if citam else "a solução está vazia e não cita" if solucoes else "nenhum .sln ou .slnx cita"
        erros.append(f'{achado} {csproj.name}: a exportação sai sem o C# e com código 0 (dotnet new sln, depois dotnet sln add "{csproj.name}")')

    fontes = {}
    for p in sorted(raiz.rglob("*.cs")):
        r = p.relative_to(raiz).as_posix()
        if not re.search(r"(?:^|/)(?:\.[^/]+|bin|obj)/", r) and not fora_do_jogo(r):
            fontes[r] = sem_comentario(p.read_text(encoding="utf-8-sig"))
    for p in sorted(raiz.rglob("*.csproj")):
        r = p.relative_to(raiz).as_posix()
        if p != csproj and not fora_do_jogo(r) and any(x.startswith(r.rpartition("/")[0] + "/") for x in fontes):
            erros.append(f'{r}: o jogo também compila esta pasta. Ponha <Compile Remove="{r.rpartition("/")[0]}/**" /> em {csproj.name}')

    # O jogo abre a DLL que existir. Editar o .cs e rodar sem compilar mostra o comportamento antigo.
    dll = raiz / ".godot/mono/temp/bin/Debug" / f"{nome}.dll"
    novos = [r for r in fontes if not dll.is_file() or (raiz / r).stat().st_mtime > dll.stat().st_mtime]
    if novos:
        estado = "mudou depois da última compilação: " + ", ".join(novos[:3]) if dll.is_file() else "não foi compilado"
        erros.append(f'{estado}: rode dotnet build "{csproj.name}"')

    # A engine acha a classe pelo nome do arquivo, com maiúsculas e tudo.
    usados = {}
    for p in [raiz / "project.godot", *raiz.rglob("*.tscn"), *raiz.rglob("*.tres")]:
        for alvo_cs in re.findall(r'"\*?res://([^"]+\.cs)"', p.read_text(encoding="utf-8", errors="replace")):
            usados.setdefault(alvo_cs, p.relative_to(raiz).as_posix())
    for r, onde in sorted(usados.items()):
        classe = Path(r).stem
        if r not in fontes:
            erros.append(f"{onde} usa {r}, que não existe ou está fora do {csproj.name}")
        elif not re.search(rf"\bclass\s+{re.escape(classe)}\b", fontes[r]):
            erros.append(f"{r} não tem uma classe chamada {classe}: o nó de {onde} fica sem script")
    presets = raiz / "export_presets.cfg"
    if fontes and presets.is_file() and re.search(r'^platform="Web"', presets.read_text(encoding="utf-8"), re.M):
        erros.append("export_presets.cfg tem um alvo Web: projeto de Godot 4 com C# não exporta para o navegador")

    # Avisos, com arquivo e linha. O mesmo conselho no mesmo arquivo vira uma linha só.
    achados = {}
    tudo = "\n".join(fontes.values())
    sinais = set(re.findall(r"\bdelegate\s+void\s+(\w+)EventHandler\b", tudo))
    membros = set(re.findall(r"\b(?:public|private|protected|internal)\b[^;={(\n]*?\b([A-Z]\w*)\s*(?:\(|\{|=|;)", tudo))
    cultura = "DefaultThreadCurrentCulture" in tudo
    for r, t in fontes.items():
        def avisar(i, conselho):
            linhas = achados.setdefault((r, conselho), [])
            if (n := t.count("\n", 0, i) + 1) not in linhas:
                linhas.append(n)
        limpo = sem_comentario(t, sem_texto=True)
        for m in POR_QUADRO.finditer(limpo):
            a, b = corpo(limpo, m.start(1))
            for padrao, conselho in LIXO:
                for x in re.finditer(padrao, t[a:b]):
                    avisar(a + x.start(), f"lixo por quadro: {conselho}")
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
           ".godot/mono/temp/bin/Debug/Jogo.dll": "", ".godot/mono/temp/obj/Gerado.cs": "class X {}"}

    def rodar(**mudar):
        with tempfile.TemporaryDirectory() as tmp:
            for n, t in {**boa, **{k.replace("__", "/"): v for k, v in mudar.pop("arquivos", {}).items()}}.items():
                if t is not None:
                    (Path(tmp) / n).parent.mkdir(parents=True, exist_ok=True)
                    (Path(tmp) / n).write_text(t, encoding="utf-8")
                    os.utime(Path(tmp) / n, (2000, 2000) if n.endswith(".dll") else (1000, 1000))
            for n in mudar.get("tocar", []):
                os.utime(Path(tmp) / n, (3000, 3000))
            return conferir(tmp)

    assert rodar() == ([], []), f"o projeto certo foi reprovado: {rodar()}"

    def erro(trecho, **mudar):
        erros, _ = rodar(**mudar)
        assert len(erros) == 1 and trecho in erros[0], f"esperava só o erro '{trecho}', e veio {erros}"

    def aviso(trecho, codigo):
        erros, avisos = rodar(arquivos={"Nave.cs": "public partial class Nave : Node {\n" + codigo + "\n}"})
        assert not erros and len(avisos) == 1 and trecho in avisos[0], f"esperava só o aviso '{trecho}', e veio {erros + avisos}"

    erro("não foi compilado", arquivos={".godot/mono/temp/bin/Debug/Jogo.dll": None})
    erro("mudou depois da última compilação: Nave.cs", tocar=["Nave.cs"])
    erro("existe Outro.csproj", arquivos={"Jogo.csproj": None, "Outro.csproj": boa["Jogo.csproj"]})
    erro("nenhum .sln ou .slnx cita", arquivos={"Jogo.slnx": None})
    erro("a solução está vazia", arquivos={"Jogo.slnx": "<Solution />"})
    erro("mais de uma solução", arquivos={"Jogo.sln": '"Jogo", "Jogo.csproj"'})
    erro("exige net10.0", arquivos={"Jogo.csproj": boa["Jogo.csproj"].replace("net10.0", "net8.0")})
    erro("o jogo também compila esta pasta", arquivos={"Jogo.csproj": boa["Jogo.csproj"].replace("testes/**", "nada/**")})
    erro("não tem uma classe chamada placar", arquivos={"project.godot": boa["project.godot"].replace("Placar.cs", "placar.cs"), "placar.cs": boa["Placar.cs"], "Placar.cs": None})
    erro("que não existe", arquivos={"cena.tscn": '[ext_resource type="Script" path="res://Sumiu.cs" id="1"]'})
    erro("não exporta para o navegador", arquivos={"export_presets.cfg": '[preset.0]\nplatform="Web"\n'})
    antigo = rodar(arquivos={"Jogo.csproj": boa["Jogo.csproj"].replace("4.8.0", "4.7.2")})
    assert not antigo[0] and "Sdk 4.7 em projeto do Godot 4.8" in antigo[1][0], f"não viu o SDK de outra versão: {antigo}"
    aviso("Nave.cs:3,4 lixo por quadro: texto vira StringName", '\n public override void _PhysicsProcess(double d) { if (Input.IsActionPressed("a")) { }\n Input.IsActionPressed("b"); }')
    aviso("busque o nó no _Ready", ' public override void _Process(double d) => GetNode<Node3D>("Arma").Show();')
    aviso("Nave.cs:2 lixo por quadro: LINQ aloca", " public override void _Process(double d) { var x = lista.Where(a => a > 1); }\n void F() { y.ToList(); }")
    aviso("Mudou é sinal feito em C#", " void _Ready() { p.Mudou += Ver; }")
    aviso("snake_case", ' void F() { Position = p; no.Set("Position", 1); }')
    aviso('lê "1.5" como 15', " float F(string s) => float.Parse(s);")
    assert rodar(arquivos={"Nave.cs": "class Nave { Nave() { CultureInfo.DefaultThreadCurrentCulture = x; float.Parse(s); } }"}) == ([], []), "avisou de cultura em projeto que já fixou a dela"
    print("ok: 11 erros e 8 avisos conferidos")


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
