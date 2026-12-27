#!/usr/bin/env python3
"""Confere uma pasta de build web antes de publicar: arquivos, tamanhos, caminhos e o que falta.

Uso:
  python3 conferir_build.py dist/ [--itch] [--inicial-mb 10]
  python3 conferir_build.py --teste
"""
import argparse
import gzip
import re
import sys
import tempfile
from pathlib import Path

COMPRIME = {".js", ".mjs", ".css", ".html", ".json", ".wasm", ".glb", ".gltf", ".pck", ".svg", ".data"}
ITCH = dict(arquivos=1000, total=500, maior=200, caminho=240)


def conferir(pasta, itch=False, inicial_mb=10):
    pasta, erros, avisos = Path(pasta), [], []
    arqs = [f for f in pasta.rglob("*") if f.is_file()]
    if not (pasta / "index.html").exists():
        erros.append("index.html não está na raiz da pasta")
    total = sum(f.stat().st_size for f in arqs)
    nomes = {f.relative_to(pasta).as_posix() for f in arqs}
    minusculos = {n.lower(): n for n in nomes}
    for f in arqs:
        if f.suffix not in (".html", ".css", ".js", ".mjs") or f.stat().st_size > 5_000_000:
            continue
        rel, t = f.relative_to(pasta).as_posix(), f.read_text(encoding="utf-8", errors="ignore")
        refs = re.findall(r'(?:src|href)=["\']([^"\'#?]+)', t) if f.suffix == ".html" else re.findall(r'url\(["\']?([^"\')#?]+)', t) if f.suffix == ".css" else []
        for r in refs:
            if re.match(r"(https?:|data:|//|mailto:|blob:)", r):
                if r.startswith("http"):
                    avisos.append(f"{rel} depende de {r.split('/')[2]}: quebra se o site cair ou bloquear")
                continue
            if r.startswith("/"):
                erros.append(f"{rel} usa caminho absoluto '{r}': quebra fora da raiz do domínio (no Vite, base: './')")
                continue
            alvo = (f.parent / r).resolve()
            try:
                a = alvo.relative_to(pasta.resolve()).as_posix()
            except ValueError:
                erros.append(f"{rel} aponta para fora da pasta: {r}")
                continue
            if a not in nomes and not alvo.is_dir():
                m = minusculos.get(a.lower())
                erros.append(f"{rel} pede '{r}'" + (f", mas o arquivo se chama '{m}': maiúscula importa no servidor" if m else ", que não existe"))
        if re.search(r"localhost|127\.0\.0\.1", t):
            avisos.append(f"{rel} contém localhost")
        if re.search(r"(sk-[A-Za-z0-9]{20}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY)", t):
            erros.append(f"{rel} parece conter um segredo")
    mapas = [n for n in nomes if n.endswith(".map")]
    if mapas:
        avisos.append(f"{len(mapas)} arquivo(s) .map: expõem o código-fonte e pesam")
    compactado = sum(len(gzip.compress(f.read_bytes(), 6)) if f.suffix in COMPRIME and f.stat().st_size < 40_000_000 else f.stat().st_size for f in arqs)
    if compactado > inicial_mb * 1048576:
        avisos.append(f"{compactado / 1048576:.1f} MB comprimidos: acima da meta de {inicial_mb} MB; carregue o resto depois do menu")
    if itch:
        if len(arqs) > ITCH["arquivos"]:
            erros.append(f"{len(arqs)} arquivos; o itch.io aceita {ITCH['arquivos']}")
        if total > ITCH["total"] * 1048576:
            erros.append(f"{total / 1048576:.0f} MB extraídos; o itch.io aceita {ITCH['total']}")
        for f in arqs:
            if f.stat().st_size > ITCH["maior"] * 1048576:
                erros.append(f"{f.name} tem mais de {ITCH['maior']} MB")
            if len(f.relative_to(pasta).as_posix()) > ITCH["caminho"]:
                erros.append(f"caminho longo demais: {f.name}")
    return dict(erros=erros, avisos=avisos, arquivos=len(arqs), total=total, compactado=compactado)


def testar():
    with tempfile.TemporaryDirectory() as d:
        d = Path(d)
        (d / "assets").mkdir()
        (d / "assets" / "Jogo.js").write_text("console.log(1)")
        (d / "index.html").write_text('<script src="./assets/Jogo.js"></script>')
        assert not conferir(d, True)["erros"], conferir(d, True)
        for html, esperado in [('<script src="/assets/Jogo.js"></script>', "absoluto"), ('<script src="assets/jogo.js"></script>', "maiúscula"), ('<img src="x.png">', "não existe")]:
            (d / "index.html").write_text(html)
            assert any(esperado in e for e in conferir(d)["erros"]), esperado
        (d / "index.html").unlink()
        assert "index.html" in conferir(d)["erros"][0]
        (d / "index.html").write_text("ok")
        (d / "assets" / "Jogo.js").write_text("fetch('http://localhost:3000'); const k='AKIA" + "A" * 16 + "'")
        r = conferir(d)
        assert any("segredo" in e for e in r["erros"]) and any("localhost" in e for e in r["avisos"])
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("pasta", nargs="?")
    p.add_argument("--itch", action="store_true", help="aplica os limites do itch.io")
    p.add_argument("--inicial-mb", type=float, default=10)
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    if not a.pasta or not Path(a.pasta).is_dir():
        p.error("informe a pasta do build")
    r = conferir(a.pasta, a.itch, a.inicial_mb)
    print(f"{r['arquivos']} arquivos, {r['total'] / 1048576:.1f} MB, cerca de {r['compactado'] / 1048576:.1f} MB com gzip")
    for e in r["erros"]:
        print("ERRO ", e)
    for e in sorted(set(r["avisos"])):
        print("AVISO", e)
    return 1 if r["erros"] else 0


if __name__ == "__main__":
    sys.exit(main())
