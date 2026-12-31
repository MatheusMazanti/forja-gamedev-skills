#!/usr/bin/env python3
"""Lê o XML que a Unity grava com -testResults (ou "unity test --output") e diz o que passou, o que falhou e onde.

Uso:
  python3 resultado.py resultado.xml [outro.xml ...]
  python3 resultado.py --teste

Sai com 0 se tudo passou, 1 se algum teste falhou, e 2 se não há resultado: arquivo ausente, cortado no meio ou sem nenhum teste.
O 2 é o caso que engana: erro de compilação, licença ou projeto aberto em outro editor, e o log diz qual.
Apague o XML antes de cada execução. Senão, você lê o resultado da anterior.
"""
import argparse
import contextlib
import io
import re
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path


def primeira(texto):
    return next((x.strip() for x in (texto or "").split("\n") if x.strip()), "sem mensagem")


def mostrar(caminho):
    """Mostra um relatório e devolve o código de saída dele."""
    try:
        raiz = ET.parse(caminho).getroot()
    except FileNotFoundError:
        print(f"{caminho}: não existe. Os testes não rodaram; procure 'error CS' e 'license' no log.")
        return 2
    except ET.ParseError:
        print(f"{caminho}: XML incompleto. O editor caiu no meio; veja o fim do log.")
        return 2
    casos = list(raiz.iter("test-case"))
    conta = {r: sum(c.get("result", "").startswith(r) for c in casos) for r in ("Passed", "Failed", "Skipped", "Inconclusive")}
    print(f"{caminho}: {conta['Passed']} passaram, {conta['Failed']} falharam, {conta['Skipped']} pulados, {conta['Inconclusive']} sem conclusão, em {float(raiz.get('duration') or 0):.1f} s")
    # Um SetUp ou TearDown da classe pode falhar sem que nenhum teste falhe: aí o erro está na suíte.
    ruins = [c for c in casos if c.get("result", "").startswith("Failed")] or [s for s in raiz.iter("test-suite") if s.find("failure") is not None]
    for c in ruins:
        falha = c.find("failure")
        pilha = falha.findtext("stack-trace") if falha is not None else ""
        onde = re.search(r"((?:Assets|Packages)[/\\][^:\n]+\.cs):(\d+)", pilha or "")
        print(f"  FALHOU {c.get('fullname')}\n         {primeira(falha.findtext('message') if falha is not None else '')}" + (f"\n         {onde[1]}:{onde[2]}" if onde else ""))
    if ruins:
        return 1
    if not conta["Passed"]:
        print("  Nenhum teste rodou: confira o filtro, o -testPlatform e se o .asmdef de teste referencia nunit.framework.dll.")
        return 2
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("xml", nargs="*", help="relatórios no formato do NUnit 3")
    ap.add_argument("--teste", action="store_true", help="roda o autoteste")
    op = ap.parse_args()
    if op.teste:
        return testar()
    if not op.xml:
        ap.error("diga qual XML ler")
    codigos = [mostrar(x) for x in op.xml]
    return 1 if 1 in codigos else max(codigos)


def testar():
    ruins = []

    def espera(ok, nome):
        if not ok:
            ruins.append(nome)
            print(f"FALHOU: {nome}")

    passou = '<test-case fullname="VidaTestes.Cura" result="Passed" duration="0.01" />'
    falhou = ('<test-case fullname="VidaTestes.Morre" result="Failed" duration="0.02"><failure><message><![CDATA[  avisos de morte\n  Expected: 1\n  But was: 2\n]]></message>'
              '<stack-trace><![CDATA[at VidaTestes.Morre () [0x00021] in /github/workspace/Assets/Testes/EditMode/VidaTestes.cs:34\n]]></stack-trace></failure></test-case>')
    pulado = '<test-case fullname="VidaTestes.Lento" result="Skipped" label="Ignored" />'
    suite = '<test-suite type="TestFixture" fullname="VidaTestes" result="Failed"><failure><message>OneTimeTearDown: disco cheio</message></failure>'
    with tempfile.TemporaryDirectory() as d:
        def ler(*corpos, cru=None):
            nomes = []
            for i, c in enumerate(corpos or [cru]):
                nomes.append(str(Path(d) / f"r{i}.xml"))
                Path(nomes[-1]).write_text(cru or f'<?xml version="1.0"?><test-run result="x" duration="1.25"><test-suite type="Assembly">{c}</test-suite></test-run>', encoding="utf-8")
            with contextlib.redirect_stdout(io.StringIO()) as saida:
                sys.argv = ["resultado.py", *nomes]
                return main(), saida.getvalue()

        codigo, saida = ler(passou + pulado)
        espera(codigo == 0 and "1 passaram, 0 falharam, 1 pulados" in saida, "relatório verde foi mal contado")
        codigo, saida = ler(passou + falhou)
        espera(codigo == 1 and "FALHOU VidaTestes.Morre" in saida, "teste que falhou não reprovou")
        espera("avisos de morte" in saida and "Assets/Testes/EditMode/VidaTestes.cs:34" in saida, "não disse a mensagem e a linha da falha")
        espera(ler(suite + passou + "</test-suite>")[0] == 1, "falha fora dos testes, no TearDown da classe, passou")
        espera(ler("")[0] == 2 and ler(pulado)[0] == 2, "relatório sem nenhum teste passou")
        espera(ler(cru='<?xml version="1.0"?><test-run><test-suite>')[0] == 2, "XML cortado no meio não foi percebido")
        espera(ler(passou, falhou)[0] == 1 and ler(passou, "")[0] == 2, "com dois relatórios, o pior não decidiu")
        with contextlib.redirect_stdout(io.StringIO()):
            sys.argv = ["resultado.py", str(Path(d) / "nada.xml")]
            espera(main() == 2, "arquivo ausente passou")
    print("autoteste: " + ("FALHOU" if ruins else "OK"))
    return 1 if ruins else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
