#!/usr/bin/env python3
"""Confere um projeto Unreal sem abrir a engine, e lê o relatório dos testes de automação.

Uso:
  python3 conferir_unreal.py projeto [pasta do projeto]          antes de compilar: erros do Unreal Header Tool, de link e de empacotamento
  python3 conferir_unreal.py testes <pasta ou arquivo> [--minimo N]   o index.json de -ReportExportPath, ou o log da execução
  python3 conferir_unreal.py --teste

"projeto" olha só o que é texto: .uproject, *.Build.cs, .h e .cpp de Source/ e Plugins/. Não substitui a compilação.
"testes" reprova também quando nenhum teste rodou: "0 testes" não é sucesso.
Linha que começa com "confira:" é suspeita, e não reprova: módulo que pode vir por outro, e arquivo binário fora do Git LFS.
Sai com 0 se está tudo certo, 1 se achou problema, e 2 se não há o que ler.
"""
import argparse
import contextlib
import io
import json
import re
import sys
import tempfile
from pathlib import Path

# O módulo de cada cabeçalho, lido na página da API de um tipo dele (30/12/2026).
MODULOS = {
    "EnhancedInput": r"InputAction|InputActionValue|InputMappingContext|EnhancedInput\w+",
    "AIModule": r"AIController|BehaviorTree/\w+|Perception/\w+|Navigation/PathFollowingComponent",
    "NavigationSystem": r"NavigationSystem",
    "UMG": r"Blueprint/UserWidget|Components/(?:TextBlock|Button|ProgressBar|Image|CanvasPanel|WidgetComponent)",
    "Slate": r"Widgets/Input/\w+", "SlateCore": r"Widgets/SWidget",
    "InputCore": r"InputCoreTypes",
    "Niagara": r"NiagaraSystem|NiagaraComponent|NiagaraFunctionLibrary",
    "GameplayTags": r"GameplayTagContainer", "GameplayTasks": r"GameplayTask",
    "GameplayAbilities": r"AbilitySystemComponent|AttributeSet|Abilities/GameplayAbility",
    "StateTreeModule": r"StateTree",
    "LevelSequence": r"LevelSequence|LevelSequencePlayer", "MovieScene": r"MovieSceneSequencePlayer",
    "HTTP": r"HttpModule", "Json": r"Dom/JsonObject", "JsonUtilities": r"JsonObjectConverter",
    "MediaAssets": r"MediaPlayer", "CinematicCamera": r"CineCameraComponent", "Landscape": r"Landscape", "Foliage": r"InstancedFoliageActor",
    "ProceduralMeshComponent": r"ProceduralMeshComponent", "CommonUI": r"CommonActivatableWidget", "OnlineSubsystem": r"OnlineSubsystem", "MetasoundEngine": r"MetasoundSource",
    "FunctionalTesting": r"FunctionalTest", "UnrealEd": r"Factories/\w+|Editor", "AssetTools": r"IAssetTools",
}
SO_DO_EDITOR = {"UnrealEd", "AssetTools", "LevelEditor", "Blutility", "EditorSubsystem", "EditorScriptingUtilities", "PropertyEditor", "ToolMenus", "EditorStyle"}
REFLEXAO = re.compile(r"^[ \t]*(UCLASS|USTRUCT|UINTERFACE)\s*\(", re.M)
TIPO = re.compile(r"^[ \t]*(UCLASS|USTRUCT|UINTERFACE)\s*\((?:[^()]|\([^()]*\))*\)\s*(?:class|struct)\s+(?:\w+_API\s+)?(\w+)[^{;]*\{", re.M)
PONTEIRO = re.compile(r"^\s*(?:const\s+)?(?:TObjectPtr\s*<|[UA][A-Z]\w+\s*\*)[^()]*;")


def ler(arquivo):
    bruto = arquivo.read_bytes()
    return bruto.decode("utf-16" if bruto[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8-sig", "ignore").replace("\r\n", "\n")


def sem_comentario(texto):
    return re.sub(r"//[^\n]*|/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m[0]), texto, flags=re.S)


def fecha(texto, abre):
    """O índice da chave que fecha a que está em texto[abre]."""
    fundo = 0
    for i in range(abre, len(texto)):
        fundo += {"{": 1, "}": -1}.get(texto[i], 0)
        if not fundo:
            return i
    return len(texto)


def dependencias(build):
    """(as que valem sempre, as que só valem no editor) de um Build.cs."""
    texto, do_editor = sem_comentario(build), ""
    while m := re.search(r"if\s*\(\s*(?:Target\.bBuildEditor|Target\.Type\s*==\s*TargetType\.Editor)[^)]*\)\s*", texto):
        fim = fecha(texto, m.end()) + 1 if texto[m.end():m.end() + 1] == "{" else texto.find(";", m.end()) + 1
        do_editor, texto = do_editor + texto[m.end():fim], texto[:m.start()] + texto[fim:]
    nomes = [set(re.findall(r'"(\w+)"', " ".join(re.findall(r"(?:Public|Private)DependencyModuleNames\s*\.\s*Add(?:Range)?\s*\((.*?)\)\s*;", t, re.S)))) for t in (texto, do_editor)]
    return nomes[0], nomes[1]


def conferir_cabecalho(nome, arquivo):
    texto, problemas = sem_comentario(ler(arquivo)), []
    linha = lambda i: texto.count("\n", 0, i) + 1
    incluidos = [(m[1], linha(m.start())) for m in re.finditer(r'^\s*#include\s+["<]([^">]+)[">]', texto, re.M)]
    gerado, refletido = f"{arquivo.stem}.generated.h", REFLEXAO.search(texto)
    achado = next((x for x in incluidos if x[0].endswith(".generated.h")), None)
    if refletido and not achado:
        problemas.append(f'{nome}:{linha(refletido.start())}: usa {refletido[1]} e não inclui "{gerado}"')
    elif achado and not refletido and not re.search(r"\b(?:UENUM|UDELEGATE)\b", texto):
        problemas.append(f"{nome}:{achado[1]}: inclui {achado[0]} sem ter UCLASS, USTRUCT ou UENUM: esse arquivo não vai existir")
    elif achado and achado[0].rsplit("/", 1)[-1] != gerado:
        problemas.append(f'{nome}:{achado[1]}: inclui {achado[0]}, e o certo é "{gerado}" (o arquivo mudou de nome?)')
    elif achado and incluidos[-1] != achado:
        problemas.append(f'{nome}:{incluidos[-1][1]}: "{incluidos[-1][0]}" vem depois do .generated.h, que precisa ser o último #include')
    for m in TIPO.finditer(texto):
        dentro = texto[m.end():fecha(texto, m.end() - 1)]
        if not re.search(r"\bGENERATED_(?:\w+_)?BODY\s*\(", dentro):
            problemas.append(f"{nome}:{linha(m.start())}: {m[2]} não tem GENERATED_BODY()")
        if m[1] == "UCLASS":
            fundo, linhas = 0, dentro.split("\n")
            for n, x in enumerate(linhas):
                if not fundo and PONTEIRO.match(x) and "UPROPERTY" not in x and not re.search(r"\bUPROPERTY\s*\(.*\)\s*$", linhas[n - 1] if n else ""):
                    problemas.append(f"{nome}:{linha(m.end()) + n}: ponteiro para UObject sem UPROPERTY(): a coleta de lixo não o vê, e ele pode apontar para memória já liberada")
                fundo += x.count("{") - x.count("}")
    return problemas, [(m[1], m[2], f"{nome}:{linha(m.start())}") for m in TIPO.finditer(texto)]


def conferir_projeto(uproject):
    """Devolve (problemas, suspeitas)."""
    raiz, problemas, suspeitas, tipos = uproject.parent, [], [], {}
    dados = json.loads(ler(uproject))
    quem = dados.get("EngineAssociation", "")
    print(f"{uproject.name}: " + (f"Unreal {quem}, instalada" if re.fullmatch(r"\d+\.\d+", quem) else f"engine compilada nesta máquina, {quem}" if quem else "sem EngineAssociation: a engine é a pasta de cima"))
    registrados = {m["Name"]: m.get("Type", "Runtime") for m in dados.get("Modules", [])}
    for extra in [*raiz.glob("Plugins/**/*.uplugin")]:
        registrados |= {m["Name"]: m.get("Type", "Runtime") for m in json.loads(ler(extra)).get("Modules", [])}
    builds = {b.name[:-9]: b for pasta in ("Source", "Plugins") for b in sorted((raiz / pasta).rglob("*.Build.cs"))}
    for nome in sorted(set(registrados) - set(builds)):
        if (raiz / "Source").is_dir() and nome in {m["Name"] for m in dados.get("Modules", [])}:
            problemas.append(f"{uproject.name}: o módulo {nome} não tem {nome}.Build.cs em Source/")
    for modulo, build in sorted(builds.items()):
        onde, tipo = build.relative_to(raiz).as_posix(), registrados.get(modulo, "Runtime")
        sempre, no_editor = dependencias(ler(build))
        if tipo not in ("Editor", "UncookedOnly", "EditorNoCommandlet", "DeveloperTool", "Program"):
            problemas += [f"{onde}: {d} só existe no editor e o módulo vai no jogo: compila aqui e falha ao empacotar. Use um módulo do tipo Editor, ou if (Target.bBuildEditor)" for d in sorted(sempre & SO_DO_EDITOR)]
        faltam, nomes = {}, {}
        for arquivo in sorted(x for x in build.parent.rglob("*") if x.suffix in (".h", ".cpp")):
            nome = arquivo.relative_to(raiz).as_posix()
            if arquivo.suffix == ".h":
                novos, achados = conferir_cabecalho(nome, arquivo)
                problemas += novos
                if arquivo.name in nomes:
                    problemas.append(f"{nome}: já existe um {arquivo.name} em {nomes[arquivo.name]}, e o Unreal Header Tool não aceita dois")
                nomes[arquivo.name] = nome
                for macro, tipo_cpp, lugar in achados:
                    outro = tipos.setdefault(tipo_cpp[1:], (macro, tipo_cpp, lugar))
                    if outro[1] != tipo_cpp:
                        problemas.append(f"{lugar}: {tipo_cpp} e {outro[1]} ({outro[2]}) têm o mesmo nome sem a primeira letra")
            for m in re.finditer(r'^\s*#include\s+["<]([^">]+)\.h[">]', sem_comentario(ler(arquivo)), re.M):
                dono = next((d for d, padrao in MODULOS.items() if re.fullmatch(padrao, m[1])), None)
                if dono and dono != modulo and dono not in sempre | no_editor and not (arquivo.parent / f"{m[1]}.h").exists():
                    faltam.setdefault(dono, f"{nome} inclui {m[1]}.h")
        suspeitas += [f"{onde} não cita o módulo {d} ({motivo}). Se o include não abrir, ou se o link terminar em LNK2019, é ele" for d, motivo in sorted(faltam.items())]
    if (raiz / ".git").exists():
        regras = ler(raiz / ".gitattributes") if (raiz / ".gitattributes").exists() else ""
        soltos = [e for e in ("uasset", "umap") if next(raiz.glob(f"Content/**/*.{e}"), None) and not re.search(rf"^\S*\.{e}\s.*filter=lfs", regras, re.M)]
        if soltos:
            suspeitas.append(".gitattributes: " + " e ".join(f"*.{e}" for e in soltos) + " fora do Git LFS")
    return problemas, suspeitas


def conferir_testes(alvo, minimo):
    """(linhas para mostrar, deu certo). Aceita o index.json e o log."""
    if alvo.is_dir():
        alvo = alvo / "index.json"
    if not alvo.is_file():
        return [f"{alvo} não existe: a engine não chegou a rodar os testes. Abra o log"], None
    texto, linhas = ler(alvo), []
    if alvo.suffix == ".json":
        baixo = lambda d: {k.lower(): v for k, v in d.items()} if isinstance(d, dict) else {}
        testes = []
        for t in map(baixo, baixo(json.loads(texto)).get("tests") or []):
            erros = [e.get("message", "") for e in (baixo(baixo(x).get("event")) for x in t.get("entries") or []) if str(e.get("type", "")).lower() == "error"]
            testes.append((t.get("fulltestpath", "?"), str(t.get("state", "?")).lower(), erros))
    else:
        testes = [(caminho, resultado.lower(), []) for resultado, caminho in re.findall(r"Test Completed\. Result=\{([^}]*)\}.*?Path=\{([^}]*)\}", texto)]
        codigo = re.search(r"TEST COMPLETE\. EXIT CODE: (-?\d+)", texto)
        if not codigo:
            linhas.append("o log não tem a linha TEST COMPLETE: a engine caiu ou foi fechada no meio")
        elif codigo[1] != "0":
            linhas.append(f"a engine terminou com o código {codigo[1]}")
    passou = [t for t in testes if t[1] in ("success", "passed")]
    pulou = [t for t in testes if t[1] == "skipped"]
    for caminho, estado, erros in testes:
        if estado not in ("success", "passed", "skipped"):
            linhas += [f"FALHOU {caminho} ({estado})", *(f"    {e}" for e in erros)]
    if len(passou) < max(1, minimo):
        linhas.append(f"{len(passou)} teste(s) passaram, e o mínimo é {max(1, minimo)}. Confira o nome pedido em RunTest e se o plugin do teste está ligado")
    return [*linhas, f"{len(testes)} testes: {len(passou)} passaram, {len(testes) - len(passou) - len(pulou)} não passaram, {len(pulou)} pulados"], not linhas


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("modo", nargs="?", choices=["projeto", "testes"])
    ap.add_argument("alvo", nargs="?", default=".")
    ap.add_argument("--minimo", type=int, default=1, metavar="N", help="com testes: reprova se menos de N passaram")
    ap.add_argument("--teste", action="store_true", help="roda o autoteste")
    op = ap.parse_args()
    if op.teste:
        return testar()
    if not op.modo:
        ap.error('diga "projeto" ou "testes"')
    alvo = Path(op.alvo).resolve()
    if op.modo == "testes":
        linhas, certo = conferir_testes(alvo, op.minimo)
        print("\n".join(linhas))
        return 2 if certo is None else 0 if certo else 1
    uproject = alvo if alvo.suffix == ".uproject" else next(iter(sorted(alvo.glob("*.uproject"))), None)
    if not uproject or not uproject.is_file():
        print(f"{alvo} não tem um arquivo .uproject")
        return 2
    problemas, suspeitas = conferir_projeto(uproject)
    print("\n".join([*problemas, *(f"confira: {s}" for s in suspeitas)]))
    print("nenhum erro no que é texto. Agora compile" if not problemas else f"{len(problemas)} problema(s)")
    return 1 if problemas else 0


def testar():
    falhas = []

    def espera(caso, certo):
        if not certo:
            falhas.append(caso)

    def rodar(*args):
        saida, antes = io.StringIO(), sys.argv
        sys.argv = ["conferir_unreal.py", *map(str, args)]
        with contextlib.redirect_stdout(saida):
            codigo = main()
        sys.argv = antes
        return codigo, saida.getvalue()

    with tempfile.TemporaryDirectory() as d:
        raiz = Path(d) / "Ação"
        jogo = raiz / "Source" / "Jogo"
        jogo.mkdir(parents=True)
        (raiz / "Jogo.uproject").write_text('\ufeff{"FileVersion": 3, "EngineAssociation": "5.9", "Modules": [{"Name": "Jogo", "Type": "Runtime"}]}', encoding="utf-8")
        build = lambda corpo: (jogo / "Jogo.Build.cs").write_text("public class Jogo : ModuleRules { public Jogo(ReadOnlyTargetRules Target) : base(Target) {\n" + corpo + "\n} }", encoding="utf-8")
        CERTO = 'PublicDependencyModuleNames.AddRange(new string[] { "Core", "Engine", "EnhancedInput" });\nif (Target.bBuildEditor) { PrivateDependencyModuleNames.Add("UnrealEd"); }'
        build(CERTO)
        BAU = '#pragma once\n#include "CoreMinimal.h"\n#include "Bau.generated.h"\nclass UTampa;\nUCLASS()\nclass JOGO_API ABau : public AActor\n{\n\tGENERATED_BODY()\n\tUPROPERTY() TObjectPtr<UTampa> Tampa;\n\tUPROPERTY(EditAnywhere, meta = (ClampMin = "0"))\n\tTObjectPtr<UTampa> Outra;\n\tvoid Abrir() { UTampa* Local = Tampa; }\n};\n'
        bau = lambda texto: (jogo / "Bau.h").write_text(texto, encoding="utf-8")
        bau(BAU)
        (jogo / "Bau.cpp").write_text('#include "Bau.h"\n#include "InputAction.h"\n// #include "AIController.h"\n', encoding="utf-8")
        codigo, texto = rodar("projeto", raiz)
        espera("acusou um projeto certo: " + texto, codigo == 0 and "Unreal 5.9, instalada" in texto)

        for caso, troca, esperado in [
            ("não viu módulo de editor no jogo", lambda: build(CERTO.replace("if (Target.bBuildEditor) ", "")), "UnrealEd só existe no editor"),
            ("não viu include depois do .generated.h", lambda: bau(BAU.replace("class UTampa;", '#include "Tampa.h"')), 'Bau.h:4: "Tampa.h" vem depois do .generated.h'),
            ("não viu .generated.h de outro arquivo", lambda: bau(BAU.replace("Bau.generated", "Caixa.generated")), 'o certo é "Bau.generated.h"'),
            ("não viu a falta do .generated.h", lambda: bau(BAU.replace('#include "Bau.generated.h"\n', "")), 'usa UCLASS e não inclui "Bau.generated.h"'),
            ("não viu a falta de GENERATED_BODY", lambda: bau(BAU.replace("GENERATED_BODY()", "")), "ABau não tem GENERATED_BODY()"),
            ("não viu ponteiro sem UPROPERTY", lambda: bau(BAU.replace("UPROPERTY() ", "")), "Bau.h:9: ponteiro para UObject sem UPROPERTY()"),
            ("não viu dois tipos com o mesmo nome", lambda: bau(BAU + "USTRUCT()\nstruct FBau\n{\n\tGENERATED_BODY()\n};\n"), "FBau e ABau"),
            ("não viu o módulo sem Build.cs", lambda: (jogo / "Jogo.Build.cs").rename(jogo / "Outro.Build.cs"), "o módulo Jogo não tem Jogo.Build.cs"),
        ]:
            troca()
            codigo, texto = rodar("projeto", raiz / "Jogo.uproject")
            espera(f"{caso}: {texto}", codigo == 1 and esperado in texto)
            build(CERTO)
            bau(BAU)
            (jogo / "Outro.Build.cs").unlink(missing_ok=True)
        for caso, corpo in [("não viu o módulo que falta", CERTO.replace(', "EnhancedInput"', "")), ("contou o módulo comentado", CERTO.replace(', "EnhancedInput" });', ' });\n// PrivateDependencyModuleNames.Add("EnhancedInput");'))]:
            build(corpo)
            codigo, texto = rodar("projeto", raiz)
            espera(f"{caso}: {texto}", codigo == 0 and "confira: Source/Jogo/Jogo.Build.cs não cita o módulo EnhancedInput (Source/Jogo/Bau.cpp inclui InputAction.h)" in texto)
        build(CERTO)
        espera("suspeitou de projeto certo", "confira" not in rodar("projeto", raiz)[1])
        (raiz / ".git").mkdir()
        (raiz / "Content").mkdir()
        (raiz / "Content" / "Fase.umap").write_bytes(b"x")
        espera("não viu mapa fora do Git LFS", "*.umap fora do Git LFS" in rodar("projeto", raiz)[1])
        (raiz / ".gitattributes").write_text("*.umap filter=lfs diff=lfs merge=lfs -text lockable\n", encoding="utf-8")
        espera("acusou mapa que está no Git LFS", "confira" not in rodar("projeto", raiz)[1])
        espera("pasta sem projeto deveria sair com 2", rodar("projeto", jogo)[0] == 2)

        caso = lambda nome, estado, erro="": {"testDisplayName": nome, "fullTestPath": f"Jogo.{nome}", "state": estado, "entries": [{"event": {"type": "Info", "message": "nada"}}, *([{"event": {"type": "Error", "message": erro}}] if erro else [])]}
        relatorio = lambda *testes: (raiz / "index.json").write_text("\ufeff" + json.dumps({"succeeded": 0, "tests": list(testes)}), encoding="utf-8")
        relatorio(caso("Pulo", "Success"), caso("Rede", "Skipped"))
        codigo, texto = rodar("testes", raiz)
        espera("reprovou um relatório certo: " + texto, codigo == 0 and "2 testes: 1 passaram, 0 não passaram, 1 pulados" in texto)
        espera("aceitou menos testes que o mínimo", rodar("testes", raiz, "--minimo", "2")[0] == 1)
        relatorio(caso("Pulo", "Success"), caso("Save", "Fail", "moedas: 5, e não 7"))
        codigo, texto = rodar("testes", raiz)
        espera("não mostrou a falha: " + texto, codigo == 1 and "FALHOU Jogo.Save (fail)\n    moedas: 5, e não 7" in texto and "nada" not in texto)
        relatorio(caso("Pulo", "Success"), caso("Save", "NotRun"))
        espera("teste que não rodou passou", rodar("testes", raiz)[0] == 1)
        relatorio()
        espera("relatório sem nenhum teste passou", rodar("testes", raiz)[0] == 1)
        espera("relatório que não existe deveria sair com 2", rodar("testes", jogo)[0] == 2)
        log = raiz / "jogo.log"
        LOG = "LogAutomationController: Display: Test Completed. Result={Success}. Name={Pulo} Path={Jogo.Pulo}\n**** TEST COMPLETE. EXIT CODE: 0 ****\n"
        log.write_bytes(LOG.encode("utf-16"))
        espera("não leu o log certo", rodar("testes", log)[0] == 0)
        log.write_text(LOG.split("****")[0], encoding="utf-8")
        espera("log cortado no meio passou", rodar("testes", log)[0] == 1)
    print("\n".join(f"FALHOU: {f}" for f in falhas) or "OK")
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
