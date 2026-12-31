#!/usr/bin/env python3
"""Confere se cada assinatura de bancada/cpp/Assinaturas/ existe na referência de API da Unreal.

As assinaturas são escritas à mão. Sem esta conferência, um nome inventado nelas faria código errado "compilar".
Cada tipo traz a página dele em um comentário "// doc: Runtime/Engine/AActor". O que vem da classe mãe pede as duas, com " + " no meio.
"guia:nome" é uma página de texto da documentação. Os membros são lidos pelo clang.
O resultado fica em bancada/cpp/api_conferida.json, com a versão da documentação e o dia.

Uso:
  python3 bancada/cpp/conferir_api.py            sem internet: reprova assinatura que ainda não foi conferida
  python3 bancada/cpp/conferir_api.py --abrir    abre as páginas das que faltam e grava o resultado
  python3 bancada/cpp/conferir_api.py --abrir --tudo   confere todas de novo (Unreal nova, por exemplo)
"""
import argparse
import datetime
import html
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

AQUI = Path(__file__).resolve().parent
ASSINATURAS, REGISTRO = AQUI / "Assinaturas", AQUI / "api_conferida.json"
DOC = "https://dev.epicgames.com/documentation/en-us/unreal-engine/"
TIPO = re.compile(r"^\s*(?:template\s*<[^>]*>\s*)?(?:class|struct|enum(?: class)?)\s+(\w+)\b[^\n]*?//\s*doc:\s*([^\n]+?)\s*$", re.M)
# Existem, mas a página do tipo não os lista. O valor é onde foram lidos.
OUTRA_FONTE = json.loads((AQUI / "outra_fonte.json").read_text(encoding="utf-8")) if (AQUI / "outra_fonte.json").exists() else {}


def assinaturas():
    """{tipo: (página, [membros])}, pela árvore do clang."""
    arquivos = sorted(ASSINATURAS.rglob("*.h"))
    paginas = {n: p for a in arquivos for n, p in TIPO.findall(a.read_text(encoding="utf-8"))}
    with tempfile.TemporaryDirectory() as d:
        fonte = Path(d) / "todas.cpp"
        fonte.write_text("".join(f'#include "{a.relative_to(ASSINATURAS).as_posix()}"\n' for a in arquivos), encoding="utf-8")
        membros = {}
        for tipo in paginas:  # um filtro por tipo: a árvore inteira, com a biblioteca padrão, tem centenas de megabytes
            membros[tipo] = set()
        r = subprocess.run([os.environ.get("CLANG", "clang++"), "-std=c++20", "-fsyntax-only", "-I", str(ASSINATURAS), "-Xclang", "-ast-list", str(fonte)], capture_output=True, text=True)
        if r.returncode:
            sys.exit("As assinaturas não compilam:\n" + r.stderr[-3000:])
        for linha in r.stdout.splitlines():
            partes = linha.strip().split("::")
            if len(partes) == 2 and partes[0] in membros:
                nome = partes[1]
                if re.fullmatch(r"\w+", nome) and nome not in paginas and not nome.startswith(("Forja_", "~")) and nome != partes[0]:
                    membros[partes[0]].add(nome)
    # -ast-list traz também campos privados e parâmetros de template: só interessa o que está escrito como membro público.
    escrito = {}
    for a in arquivos:
        texto = re.sub(r"//[^\n]*", "", a.read_text(encoding="utf-8"))
        for m in re.finditer(r"\b(class|struct|enum(?: class)?)\s+(\w+)\b([^;{]*)\{", texto):
            if m.group(2) not in paginas:
                continue
            i = fim = m.end()
            fundo = 1
            while fundo:
                fundo += {"{": 1, "}": -1}.get(texto[fim], 0)
                fim += 1
            corpo = texto[i:fim]
            publico = corpo if m.group(1) != "class" else "".join(p for p in re.split(r"(?=\b(?:public|private|protected):)", corpo) if p.startswith("public:"))
            escrito[m.group(2)] = re.split(r"\bprivate:", publico)[0] if m.group(1) != "class" else publico
    return {t: (p, sorted(x for x in membros[t] if re.search(rf"\b{x}\b", escrito.get(t, "")))) for t, p in paginas.items()}


def abrir(paginas):
    """O texto das páginas de um tipo, juntas, ou None se faltar alguma."""
    textos = [abrir_uma(p) for p in paginas.split(" + ")]
    if any(t == "" for t, _ in textos):
        return "", ""
    return (None, "") if any(t is None for t, _ in textos) else (" ".join(t for t, _ in textos), textos[0][1])


def abrir_uma(pagina):
    """Texto da página, ou None se ela não existe. O site responde 200 mesmo sem página: aí falta o título."""
    for tentativa in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(DOC + (pagina[5:] if pagina.startswith("guia:") else "API/" + pagina), headers={"User-Agent": "Mozilla/5.0"}), timeout=40) as r:
                texto = r.read().decode("utf-8", "ignore")
            titulo = re.search(r"<title>([^<]*)", texto)
            return (html.unescape(re.sub(r"<[^>]+>", " ", texto)), re.search(r"Engine ([\d.]+) Documentation", titulo.group(1)).group(1)) if titulo else (None, "")
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None, ""
        except Exception:
            pass
        time.sleep(2 * (tentativa + 1))
    return "", ""


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--abrir", action="store_true", help="procura na documentação o que falta conferir")
    ap.add_argument("--tudo", action="store_true", help="com --abrir, confere todas de novo")
    op = ap.parse_args()
    tipos, feito = assinaturas(), json.loads(REGISTRO.read_text(encoding="utf-8")) if REGISTRO.exists() else {}
    nomes = {t: [t, *(f"{t}::{m}" for m in ms)] for t, (_, ms) in tipos.items()}
    feito = {n: v for n, v in feito.items() if any(n in ns for ns in nomes.values())}
    falta = {t: [n for n in ns if op.tudo or n not in feito] for t, ns in nomes.items()}
    falta, ruins = {t: ns for t, ns in falta.items() if ns}, []
    if op.abrir and falta:
        hoje = datetime.date.today().strftime("%d/%m/%Y")
        with ThreadPoolExecutor(5) as fila:
            for (t, ns), (texto, versao) in zip(falta.items(), fila.map(lambda x: abrir(tipos[x][0]), falta)):
                if texto == "":
                    ruins.append(f"{t}: a página não abriu, tente de novo ({tipos[t][0]})")
                    continue
                for n in ns:
                    membro = n[len(t) + 2:].removesuffix("_Implementation")
                    if n in OUTRA_FONTE:
                        feito[n] = OUTRA_FONTE[n]
                    elif texto is None or (membro and not re.search(rf"\b{re.escape(membro)}\b", texto)):
                        ruins.append(f"{n}: não está em {tipos[t][0]}")
                        feito.pop(n, None)
                    else:
                        feito[n] = f"{versao}, {hoje}"
        REGISTRO.write_text(json.dumps(dict(sorted(feito.items())), ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    elif falta:
        ruins = [f"{n}: assinatura sem conferência na documentação (rode com --abrir)" for ns in falta.values() for n in ns]
    print("\n".join(ruins))
    print(f"{len(feito)} de {sum(map(len, nomes.values()))} assinaturas conferidas na referência da Unreal.")
    return 1 if ruins else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
