#!/usr/bin/env python3
"""Acha o "Missing Script" sem abrir a Unity: GUID usado em cena, prefab ou asset que nenhum .meta declara.

Uso:
  python3 referencias.py [pasta do projeto]
  python3 referencias.py . --tambem ../MeuPacote    pacote que o manifest.json aponta com "file:", fora do projeto
  python3 referencias.py --teste

Acusa também arquivo de Assets/ sem .meta e GUID repetido em dois .meta.
Os GUIDs dos pacotes vêm de Library/PackageCache, que a Unity cria na primeira vez que abre o projeto.
Sai com 0 se está tudo ligado, 1 se achou problema, e 2 se faltou a PackageCache para decidir.
Projeto antigo pode ter sobra que ninguém usa: rode antes e depois da mudança e compare as duas saídas.
"""
import argparse
import contextlib
import io
import re
import sys
import tempfile
from pathlib import Path

COM_REFERENCIA = {".unity", ".prefab", ".asset", ".mat", ".controller", ".overridecontroller", ".anim", ".playable", ".mask", ".asmdef", ".asmref", ".spriteatlas", ".terrainlayer"}
DONO = re.compile(r"^guid: ([0-9a-f]{32})", re.M)
USO = re.compile(r"(?<!product)guid:\s*([0-9a-f]{32})", re.I)  # "guid: ..." no YAML e "GUID:..." no .asmdef; productGUID é o jogo
DA_ENGINE = re.compile(r"^0{16}[0-9a-f]0{15}$")          # malha, material e script que moram no próprio editor


def ler(arquivo):
    return arquivo.read_text(encoding="utf-8", errors="ignore")


def ignorado(caminho):
    """O que a Unity não importa: começa com ponto, termina com ~, .tmp ou pasta cvs."""
    return any(p.startswith(".") or p.endswith("~") or p.lower() == "cvs" for p in caminho.parts) or caminho.suffix == ".tmp"


def conferir(projeto, extras=()):
    """Devolve (problemas, dúvidas), cada um com linhas prontas para mostrar."""
    problemas, donos = [], {}
    for pasta in [projeto / "Assets", projeto / "Packages", projeto / "Library" / "PackageCache", *extras]:
        for meta in sorted(pasta.rglob("*.meta")):
            if not ignorado(meta.relative_to(pasta).with_suffix("")) and (m := DONO.search(ler(meta))):
                donos.setdefault(m[1], []).append(meta)
    for guid, metas in sorted(donos.items()):
        if len(metas) > 1:
            problemas.append(f"GUID repetido {guid}: " + " e ".join(m.relative_to(projeto).as_posix() if projeto in m.parents else str(m) for m in metas))

    quebradas = []
    for arquivo in sorted(x for p in ("Assets", "Packages", "ProjectSettings") for x in (projeto / p).rglob("*")):
        nome = arquivo.relative_to(projeto)
        if ignorado(nome):
            continue
        if nome.parts[0] == "Assets" and arquivo.suffix != ".meta" and not Path(f"{arquivo}.meta").exists():
            problemas.append(f"{nome.as_posix()}: sem .meta; abra o projeto para a Unity criar, e envie os dois juntos")
        if arquivo.suffix.lower() in COM_REFERENCIA and arquivo.is_file():
            for n, linha in enumerate(ler(arquivo).split("\n"), 1):
                for guid in USO.findall(linha):
                    if guid.lower() not in donos and not DA_ENGINE.match(guid) and int(guid, 16):
                        quebradas.append(f"{nome.as_posix()}:{n}: {'SCRIPT PERDIDO' if 'm_Script' in linha else 'referência perdida'}, GUID {guid}")
    if quebradas and not (projeto / "Library" / "PackageCache").is_dir():
        return problemas, quebradas
    return problemas + quebradas, []


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("projeto", nargs="?", default=".", help="pasta que tem Assets/ e ProjectSettings/")
    ap.add_argument("--tambem", action="append", default=[], metavar="PASTA", help="outra pasta com .meta; pode repetir")
    ap.add_argument("--teste", action="store_true", help="roda o autoteste")
    op = ap.parse_args()
    if op.teste:
        return testar()
    projeto = Path(op.projeto).resolve()
    if not (projeto / "Assets").is_dir():
        print(f"{projeto} não tem a pasta Assets/: não é um projeto Unity")
        return 2
    problemas, duvidas = conferir(projeto, [Path(p).resolve() for p in op.tambem])
    print("\n".join(problemas + duvidas) or "nenhuma referência perdida")
    if any("perdid" in p.lower() for p in problemas):
        print('\nQuem era o dono: git log --all --oneline -S"<GUID>" -- "*.meta"')
    if duvidas:
        print(f"\n{len(duvidas)} GUID(s) podem ser de pacotes: falta Library/PackageCache. Abra o projeto uma vez na Unity e rode de novo.")
    return 1 if problemas else 2 if duvidas else 0


def testar():
    ruins = []

    def espera(ok, nome):
        if not ok:
            ruins.append(nome)
            print(f"FALHOU: {nome}")

    with tempfile.TemporaryDirectory() as d:
        p = Path(d).resolve()
        porta, urp, sumido = "a" * 32, "b" * 32, "c" * 32

        def gravar(nome, texto):
            (p / nome).parent.mkdir(parents=True, exist_ok=True)
            (p / nome).write_text(texto, encoding="utf-8")

        def rodar(*extra):
            with contextlib.redirect_stdout(io.StringIO()) as saida:
                sys.argv = ["referencias.py", str(p), *extra]
                return main(), saida.getvalue()

        gravar("Assets/Porta.cs", "class Porta {}")
        gravar("Assets/Porta.cs.meta", f"fileFormatVersion: 2\nguid: {porta}\n")
        gravar("Assets/.gitkeep", "")
        cena = f"MonoBehaviour:\n  m_Script: {{fileID: 11500000, guid: {porta}, type: 3}}\n  m_Mesh: {{fileID: 10202, guid: 0000000000000000e000000000000000, type: 0}}\n  vazio: {{fileID: 0, guid: {'0' * 32}, type: 0}}\n"
        gravar("Assets/Fase.unity", cena)
        gravar("Assets/Fase.unity.meta", f"guid: {'d' * 32}\n")
        gravar("ProjectSettings/ProjectSettings.asset", f"  productGUID: {sumido}\n")
        espera(rodar()[0] == 0, "projeto inteiro foi reprovado")

        gravar("Assets/Fase.unity", cena + f"  m_Script: {{fileID: 11500000, guid: {urp}, type: 3}}\n")
        codigo, saida = rodar()
        espera(codigo == 2 and "PackageCache" in saida, "sem a PackageCache, script de pacote virou defeito")
        gravar("Library/PackageCache/com.unity.x@1/Camera.cs.meta", f"guid: {urp}\n")
        espera(rodar()[0] == 0, "não reconheceu o script de um pacote")

        gravar("Assets/Porta.cs.meta", f"fileFormatVersion: 2\nguid: {sumido}\n")  # o que acontece ao mover o .cs sem o .meta
        codigo, saida = rodar()
        espera(codigo == 1 and f"Assets/Fase.unity:2: SCRIPT PERDIDO, GUID {porta}" in saida, "não achou o script que perdeu o .meta")
        espera(rodar("--tambem", str(p / "fora"))[0] == 1, "pasta extra vazia mudou o resultado")
        gravar("fora/Porta.cs.meta", f"guid: {porta}\n")
        espera(rodar("--tambem", str(p / "fora"))[0] == 0, "não leu o pacote que fica fora do projeto")

        gravar("Assets/Porta.cs.meta", f"guid: {porta}\n")
        gravar("Assets/Copia.cs", "")
        espera("Assets/Copia.cs: sem .meta" in rodar()[1], "não acusou arquivo sem .meta")
        gravar("Assets/Copia.cs.meta", f"guid: {porta}\n")
        codigo, saida = rodar()
        espera(codigo == 1 and "GUID repetido" in saida, "não acusou GUID repetido")
        gravar("Assets/Copia.cs.meta", f"guid: {'e' * 32}\n")
        gravar("Assets/Jogo.asmdef", f'{{"name": "Jogo", "references": ["GUID:{sumido}"]}}')
        gravar("Assets/Jogo.asmdef.meta", f"guid: {'f' * 32}\n")
        espera("Assets/Jogo.asmdef:1: referência perdida" in rodar()[1], "não leu a referência de um .asmdef")
        (p / "Assets/Jogo.asmdef").write_text("{}", encoding="utf-8")

        exemplo = "9" * 32  # Samples~ de um pacote: a Unity não importa a pasta, e o botão Import copia tudo para Assets/, com os mesmos GUIDs
        gravar("Library/PackageCache/com.unity.x@1/Samples~/Exemplo.cs.meta", f"guid: {exemplo}\n")
        gravar("Packages/meu.pacote/Samples~/Demo.unity", f"  m_Script: {{fileID: 11500000, guid: {exemplo}, type: 3}}\n")
        espera(rodar()[0] == 0, "leu a cena de uma pasta que a Unity não importa")
        gravar("Assets/Fase.unity", cena + f"  m_Script: {{fileID: 11500000, guid: {exemplo}, type: 3}}\n")
        espera("SCRIPT PERDIDO" in rodar()[1], "deu por presente um script que só existe em Samples~")
        gravar("Assets/Exemplo.cs", "")
        gravar("Assets/Exemplo.cs.meta", f"guid: {exemplo}\n")
        espera(rodar()[0] == 0, "chamou de GUID repetido o exemplo importado de um pacote")
    print("autoteste: " + ("FALHOU" if ruins else "OK"))
    return 1 if ruins else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
