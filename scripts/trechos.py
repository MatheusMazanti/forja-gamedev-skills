#!/usr/bin/env python3
"""Copia para os textos das skills o código que os testes rodam.

No arquivo testado, o trecho fica entre duas marcas, no comentário da linguagem:
    # trecho: spray
    ...
    # fim: spray
No SKILL.md (ou em references/*.md), a cerca do bloco diz de onde ele vem:
    ```gdscript demo/spray.gd#spray
O mesmo nome pode marcar mais de um pedaço: eles saem juntos, na ordem do arquivo.
Quando um teste de bancada/testes/ lê o bloco direto do SKILL.md e o executa, a origem é a palavra "bancada".

Uso:
  python3 scripts/trechos.py             reescreve os blocos a partir dos arquivos testados
  python3 scripts/trechos.py --conferir  falha se algum bloco for diferente do arquivo (o validador faz o mesmo)
"""
import argparse
import re
import sys
import textwrap
from collections import namedtuple
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
MARCA = re.compile(r"^\s*(?://|#|;|--|/\*)\s*(trecho|fim):\s*([a-z0-9-]+)\s*(?:\*/)?\s*$")
CERCA = re.compile(r"^(\s*)(`{3,}|~{3,})\s*([^`]*?)\s*$")
Bloco = namedtuple("Bloco", "inicio fim recuo cerca lingua origem codigo")  # linhas da cerca que abre e da que fecha, a partir de 1


def ler_blocos(texto):
    """Todos os blocos cercados, como no CommonMark: ``` ou ~~~, com recuo, e fecho com pelo menos o mesmo número de marcas."""
    linhas, blocos, i = texto.split("\n"), [], 0
    while i < len(linhas):
        m = CERCA.match(linhas[i])
        if not m:
            i += 1
            continue
        recuo, cerca, info = m.groups()
        fecho = re.compile(rf"^\s*{re.escape(cerca[0])}{{{len(cerca)},}}\s*$")
        fim = next((j for j in range(i + 1, len(linhas)) if fecho.match(linhas[j])), None)
        if fim is None:
            raise ValueError(f"o bloco aberto na linha {i + 1} não fecha")
        partes = info.split(None, 1)
        codigo = "\n".join(x[len(recuo):] if x.startswith(recuo) else x.lstrip() for x in linhas[i + 1:fim])
        blocos.append(Bloco(i + 1, fim + 1, recuo, cerca, partes[0].lower() if partes else "", partes[1] if len(partes) > 1 else "", codigo))
        i = fim + 1
    return blocos


def sem_codigo(texto):
    """O texto sem os blocos cercados."""
    linhas = texto.split("\n")
    for b in ler_blocos(texto):
        linhas[b.inicio - 1:b.fim] = [None] * (b.fim - b.inicio + 1)
    return "\n".join(x for x in linhas if x is not None)


def ler_trechos(texto):
    """Devolve {nome: (código, [(primeira linha, última linha), ...])}, com as linhas contadas a partir de 1."""
    abertos, partes, faixas = {}, {}, {}
    for n, linha in enumerate(texto.split("\n"), 1):
        m = MARCA.match(linha)
        if m and m.group(1) == "trecho":
            if m.group(2) in abertos:
                raise ValueError(f"trecho '{m.group(2)}' aberto duas vezes (linha {n})")
            abertos[m.group(2)] = (n, [])
        elif m:
            if m.group(2) not in abertos:
                raise ValueError(f"'fim: {m.group(2)}' sem começo (linha {n})")
            inicio, linhas = abertos.pop(m.group(2))
            partes.setdefault(m.group(2), []).append(textwrap.dedent("\n".join(linhas)).strip("\n"))
            faixas.setdefault(m.group(2), []).append((inicio + 1, n - 1))
        else:
            for _, linhas in abertos.values():
                linhas.append(linha)
    if abertos:
        raise ValueError(f"trecho sem fim: {', '.join(abertos)}")
    return {nome: ("\n".join(p), faixas[nome]) for nome, p in partes.items()}


def buscar(pasta, origem):
    """Código de 'demo/arquivo.gd#nome', contado a partir da pasta da skill."""
    arquivo, _, nome = origem.partition("#")
    alvo = (pasta / arquivo).resolve()
    if not nome or not alvo.is_file() or pasta.resolve() not in alvo.parents:
        raise ValueError(f"'{origem}' não aponta para um trecho de arquivo desta skill (use arquivo#nome)")
    try:
        achados = ler_trechos(alvo.read_text(encoding="utf-8"))
    except ValueError as e:
        raise ValueError(f"{arquivo}: {e}") from None
    if nome not in achados:
        raise ValueError(f"{arquivo} não marca o trecho '{nome}'")
    if not achados[nome][0].strip():
        raise ValueError(f"o trecho '{nome}' de {arquivo} está vazio")
    return achados[nome][0]


def textos(pasta):
    return [pasta / "SKILL.md", *sorted((pasta / "references").rglob("*.md"))]


def atualizar(pasta, gravar):
    """Confere (e, com gravar, reescreve) os blocos de uma skill. Devolve a lista de problemas."""
    problemas = []
    for arq in textos(pasta):
        texto = arq.read_text(encoding="utf-8")
        nome, linhas = arq.relative_to(pasta).as_posix(), texto.split("\n")
        try:
            blocos = ler_blocos(texto)
        except ValueError as e:
            problemas.append(f"{nome}: {e}")
            continue
        for b in reversed(blocos):  # de baixo para cima, para as linhas de cima não mudarem de número
            if not b.origem or b.origem == "bancada":
                continue
            try:
                codigo = buscar(pasta, b.origem)
            except ValueError as e:
                problemas.append(f"{nome}:{b.inicio}: {e}")
                continue
            if codigo != b.codigo and not gravar:
                problemas.append(f"{nome}:{b.inicio}: o bloco é diferente de {b.origem}; rode python3 scripts/trechos.py")
            linhas[b.inicio:b.fim - 1] = [b.recuo + x if x else x for x in codigo.split("\n")]
        if gravar and "\n".join(linhas) != texto:
            arq.write_text("\n".join(linhas), encoding="utf-8")
            print(f"atualizado {arq.relative_to(RAIZ)}")
    return problemas


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("skills", nargs="*", help="nomes das skills (sem nome, todas)")
    ap.add_argument("--conferir", action="store_true", help="só confere, não grava")
    op = ap.parse_args()
    pastas = [a.parent for a in sorted((RAIZ / "plugins").glob("*/skills/*/SKILL.md")) if not op.skills or a.parent.name in op.skills]
    faltam = set(op.skills) - {p.name for p in pastas}
    if faltam:
        print(f"skill não encontrada: {', '.join(sorted(faltam))}")
        return 2
    problemas = [f"{p.name}/{m}" for p in pastas for m in atualizar(p, not op.conferir)]
    print("\n".join(problemas) if problemas else "trechos em dia")
    return 1 if problemas else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
