#!/usr/bin/env python3
"""Confere se os links dos textos ainda abrem. Precisa de internet; o CI roda uma vez por semana.

Uso:
  python3 scripts/links.py            confere todos os .md do repositório
  python3 scripts/links.py --teste    autoteste, sem internet

Reprova só o que sumiu (404, 410 ou endereço que não existe). Site que recusa robô ou está fora do ar vira AVISO.
"""
import argparse
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
LINK = re.compile(r"https?://[^\s<>\"'`\]]+")
EXEMPLO = re.compile(r"^https?://(?:localhost|127\.0\.0\.1|\[|(?:[^/]*\.)?(?:example\.(?:com|org)|seu-?(?:jogo|site|dominio|usuario))|[^/]*<)|[<{$]|\.\.\.")
AGENTE = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36"


def limpar(url):
    """Tira a pontuação da frase e o parêntese que fecha o link do Markdown, sem estragar endereço com parênteses."""
    while url and (url[-1] in ".,;:!?*_|" or (url[-1] == ")" and url.count(")") > url.count("("))):
        url = url[:-1]
    return url.split("#")[0]


def colher(raiz):
    """{url: [arquivos em que aparece]}, sem os endereços de exemplo e os que estão em bloco de código."""
    achados = {}
    for arq in sorted(raiz.rglob("*.md")):
        if any(p in ("node_modules", ".git", "saida") for p in arq.parts):
            continue
        texto = re.sub(r"^```.*?^```", "", arq.read_text(encoding="utf-8"), flags=re.S | re.M)
        for url in {limpar(u) for u in LINK.findall(texto)}:
            if not EXEMPLO.search(url):
                achados.setdefault(url, []).append(arq.relative_to(raiz).as_posix())
    return achados


def julgar(codigo):
    return "ok" if codigo and codigo < 400 else "quebrado" if codigo in (404, 410, None) else "aviso"


def abrir(url, abridor=urllib.request.urlopen):
    """Devolve (veredito, detalhe). Tenta de novo porque a rede do CI oscila."""
    for tentativa in range(3):
        try:
            with abridor(urllib.request.Request(url, headers={"User-Agent": AGENTE, "Accept": "text/html,*/*"}), timeout=25) as r:
                return julgar(r.status), str(r.status)
        except urllib.error.HTTPError as e:
            if e.code in (404, 410):
                return "quebrado", str(e.code)
            detalhe, veredito = str(e.code), "aviso"
        except urllib.error.URLError as e:
            detalhe = str(e.reason)
            veredito = "quebrado" if re.search(r"not known|getaddrinfo|No address", detalhe) else "aviso"
        except Exception as e:  # conexão cortada no meio, certificado, tempo esgotado
            detalhe, veredito = type(e).__name__, "aviso"
        time.sleep(1.5 * tentativa)
    return veredito, detalhe


def testar():
    assert limpar("https://a.b/c).") == "https://a.b/c", "pontuação da frase entrou no link"
    assert limpar("https://a.b/c_(d)") == "https://a.b/c_(d)", "endereço com parênteses foi cortado"
    assert limpar("https://a.b/c#parte") == "https://a.b/c", "a âncora faz o mesmo endereço ser pedido duas vezes"
    assert EXEMPLO.search("http://127.0.0.1:8000/mcp") and EXEMPLO.search("https://seu-jogo.com/x") and not EXEMPLO.search("https://docs.unity.com/en-us") and not EXEMPLO.search("https://museum.org/x"), "exemplo confundido com link"
    assert [julgar(c) for c in (200, 301, 404, 410, None, 403, 429, 503)] == ["ok", "ok"] + ["quebrado"] * 3 + ["aviso"] * 3, "veredito errado para o código da página"

    def some(req, timeout):
        raise urllib.error.HTTPError(req.full_url, 404, "x", {}, None)
    assert abrir("https://a.b", some)[0] == "quebrado", "página que sumiu passou"
    assert len(colher(RAIZ)) > 30, "quase nenhum link encontrado"
    print("ok")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--teste", action="store_true", help="autoteste, sem internet")
    if ap.parse_args().teste:
        return testar()
    links = colher(RAIZ)
    with ThreadPoolExecutor(8) as fila:
        res = dict(zip(links, fila.map(abrir, links)))
    for tipo in ("aviso", "quebrado"):
        for url, (veredito, detalhe) in res.items():
            if veredito == tipo:
                print(f"{'ERRO ' if tipo == 'quebrado' else 'AVISO'} {url} ({detalhe}): {', '.join(links[url])}")
    n = sum(v == "quebrado" for v, _ in res.values())
    print(f"{len(res)} links, {n} quebrado(s), {sum(v == 'aviso' for v, _ in res.values())} sem conferir.")
    return 1 if n else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
