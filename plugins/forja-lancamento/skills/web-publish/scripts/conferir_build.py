#!/usr/bin/env python3
"""Confere uma pasta de build web antes de publicar: arquivos, tamanhos, caminhos e o que falta.

Uso:
  python3 conferir_build.py dist/ [--itch] [--inicial-mb 10] [--ignorar "/api/*.json"]
  python3 conferir_build.py --teste
"""
import argparse
import contextlib
import fnmatch
import gzip
import io
import os
import posixpath
import re
import sys
import tempfile
from pathlib import Path, PurePosixPath
from urllib.parse import unquote

COMPRIME = {".js", ".mjs", ".css", ".html", ".json", ".wasm", ".glb", ".gltf", ".pck", ".svg", ".data"}
ITCH = dict(arquivos=1000, total=500, maior=200, caminho=240)

MAIOR_TEXTO = 40_000_000  # bytes; acima disso o arquivo não é lido, e o relatório avisa

# Caminho que termina em extensão de asset. Sem espaço, vírgula nem ${...}: isso é frase ou caminho montado na hora.
CAMINHO = (r"""([^"'`\s<>{}|\\^$*,;()]*[\w%-]\.(?:png|jpe?g|webp|avif|gif|svg|ktx2?|basis|hdr|exr|glb|gltf|bin|fbx|obj|mp3|ogg|wav|m4a|flac|mp4|webm"""
           r"""|woff2?|ttf|otf|wasm|json|atlas|fnt|tmj|ldtk|pck|data|m?js|css))(?:[?#][^"'`\s)]*)?""")
EM_JS = re.compile(r"""(["'`])""" + CAMINHO + r"""\1|\burl\(\\?["']?""" + CAMINHO + r"""\\?["']?\)""", re.I)
EM_CSS = re.compile(r"""url\(\s*(?:"([^"#?]+)|'([^'#?]+)|([^"')#?]+))""")  # entre aspas, o nome pode ter parêntese
EM_HTML = re.compile(r"""(?:src|href)=["']([^"'#?]+)""")
ESTILO = re.compile(r"""<style\b[^>]*>(.*?)</style>|\bstyle=(["'])(.*?)\2""", re.S | re.I)
CODIGO = re.compile(r"<script\b[^>]*>(.*?)</script>", re.S | re.I)
COMENTARIO = re.compile(r"(?:^|(?<=\s))/\*.*?\*/|^\s*//[^\n]*", re.S | re.M)
# String que começa com "/". O (?=) não consome o texto: em f("x"/2,"/y.png"), a aspa que fecha "x" não esconde a que abre o caminho.
ABSOLUTA = re.compile(r"""(["'`])/(?!/)(?=([^"'`\\\n]*)\1)""")
MUDA_PASTA = re.compile(r"\bset\w*(?:Path|URL)\(\s*$")  # setPath e setBaseURL do Phaser; setPath, setDecoderPath e setTranscoderPath do three.js
SOMADO = re.compile(r"(?:\+|\bconcat\([^()]*)\s*$")  # base + "/x.png": a barra é só a emenda
SEGREDO = re.compile(r"(?<![A-Za-z0-9+/])(?:sk-[A-Za-z0-9]{20}|AKIA[0-9A-Z]{16}(?![A-Za-z0-9+/]))|-----BEGIN [A-Z ]*PRIVATE KEY")  # solto: no meio de um wasm em base64 aparece por acaso
DECODIFICADOR = re.compile(r"(?:^|/)(?:basis_transcoder|draco_)[\w.]*$")  # three.js, drei e PixiJS citam os dois mesmo sem usar
CARREGA = re.compile(r"(?:\b(?:load\w*|fetch|Audio|Worker|image|audio|video|atlas|spritesheet|tilemap\w*|json)\((?:[^()]*,)?\s*\[?|\bsrc\s*=)\s*$")


def urls_css(css):
    return ["".join(m).strip() for m in EM_CSS.findall(css)]


def caminhos_no_js(texto, nomes, minusculos):
    """Procura os caminhos escritos no código. Devolve (erros, avisos), cada um com o caminho e o motivo.

    Só é erro o que dá para provar: o arquivo existe no build, mas o caminho não chega nele. Caminho sem arquivo é aviso,
    porque biblioteca também traz nome de exemplo. Um nome sozinho, sem pasta, só conta se estiver em uma chamada que carrega.
    """
    erros, avisos, vistos = [], [], set()
    pastas = {p.as_posix() for n in nomes for p in PurePosixPath(n).parents}  # a raiz é "."
    absoluto = lambda r: (r, f", caminho absoluto que quebra fora da raiz do domínio. O base do Vite não muda texto dentro do código: escreva import.meta.env.BASE_URL + '{r[1:]}'")
    for m in ABSOLUTA.finditer(texto):  # começa com "/" e existe no build: é erro com qualquer extensão, espaço ou parêntese
        r, antes = "/" + unquote(re.split(r"[?#]", m[2])[0]), texto[max(0, m.start() - 120):m.start()]
        n = posixpath.normpath(r.strip("/") or ".")
        if r in vistos or SOMADO.search(antes):
            continue
        if n in nomes or (n in pastas and MUDA_PASTA.search(antes)):
            erros.append(absoluto(r))
        elif n in pastas and n != ".":
            avisos.append((r, ", pasta do build a partir da raiz do domínio; se for para carregar arquivo, some import.meta.env.BASE_URL"))
        else:
            continue
        vistos.add(r)
    for m in EM_JS.finditer(texto):
        r, antes = unquote(m[2] or m[3]), texto[max(0, m.start() - 120):m.start()]
        if r in vistos or r.startswith("//") or re.match(r"[a-z][\w+.-]*:", r, re.I):
            continue
        n = re.sub(r"^(\.\./)+", "", posixpath.normpath(r.lstrip("/")))
        somado = SOMADO.search(antes)
        # setPath() e new URL(x, import.meta.url) mudam o ponto de partida, então basta o fim do caminho bater.
        igual = next((a for a in nomes if a == n or a.endswith("/" + n)), None)
        outra = None if igual else next((a for b, a in minusculos.items() if b == n.lower() or b.endswith("/" + n.lower())), None)
        if outra:
            erros.append((r, f", mas o arquivo se chama '{outra}': maiúscula importa no servidor"))
        elif r.startswith("/") and not somado and n in nomes:
            erros.append(absoluto(r))
        elif not igual and not somado and ("/" in n or m[3] or CARREGA.search(antes)) and not DECODIFICADOR.search(n):
            avisos.append((r, ", que não está no build"))
        else:
            continue
        vistos.add(r)
    return erros, avisos


def conferir(pasta, itch=False, inicial_mb=10, ignorar=()):
    pasta, erros, avisos = Path(pasta), [], []
    arqs = [f for f in pasta.rglob("*") if f.is_file()]
    if not (pasta / "index.html").exists():
        erros.append("index.html não está na raiz da pasta")
    total = sum(f.stat().st_size for f in arqs)
    nomes = {f.relative_to(pasta).as_posix() for f in arqs}
    minusculos = {n.lower(): n for n in nomes}
    ignorado = lambda r: any(fnmatch.fnmatchcase(r, i) for i in ignorar)
    for f in arqs:
        if f.suffix not in (".html", ".css", ".js", ".mjs"):
            continue
        rel = f.relative_to(pasta).as_posix()
        if f.stat().st_size > MAIOR_TEXTO:
            avisos.append(f"{rel} é grande demais e não foi lido")
            continue
        t = f.read_text(encoding="utf-8", errors="ignore")
        limpo = COMENTARIO.sub("", t)
        if f.suffix == ".html":
            refs, codigo = EM_HTML.findall(t) + urls_css("\n".join(a or b for a, _, b in ESTILO.findall(t))), "\n".join(CODIGO.findall(limpo))
        else:
            refs, codigo = (urls_css(limpo), "") if f.suffix == ".css" else ([], limpo)
        for lista, achados in zip((erros, avisos), caminhos_no_js(codigo, nomes, minusculos)):
            lista += [f"{rel} pede '{r}' no código{motivo}" for r, motivo in achados if not ignorado(r)]
        for r in dict.fromkeys(refs):
            if ignorado(r):
                continue
            if re.match(r"(https?:|data:|//|mailto:|blob:)", r):
                if r.startswith("http"):
                    avisos.append(f"{rel} depende de {r.split('/')[2]}: quebra se o site cair ou bloquear")
                continue
            if r.startswith("/"):
                erros.append(f"{rel} usa caminho absoluto '{r}': quebra fora da raiz do domínio (no Vite, base: './')")
                continue
            # abspath, e não resolve(): no Windows, resolve() troca o nome pedido pelo do disco e esconde a maiúscula errada.
            alvo = Path(os.path.abspath(f.parent / unquote(r)))
            try:
                a = alvo.relative_to(os.path.abspath(pasta)).as_posix()
            except ValueError:
                erros.append(f"{rel} aponta para fora da pasta: {r}")
                continue
            if a not in nomes and not alvo.is_dir():
                m = minusculos.get(a.lower())
                erros.append(f"{rel} pede '{r}'" + (f", mas o arquivo se chama '{m}': maiúscula importa no servidor" if m else ", que não existe"))
        if re.search(r"localhost|127\.0\.0\.1", t):
            avisos.append(f"{rel} contém localhost")
        if SEGREDO.search(t):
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


# O jeito certo de pedir um arquivo no código, com o Vite, como está no SKILL.md. O autoteste confere que ele passa e que o errado reprova.
CERTO = """
// no lugar de loader.load('/modelos/heroi.glb', aoCarregar):
loader.load(import.meta.env.BASE_URL + 'modelos/heroi.glb', aoCarregar);
"""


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

        # O código como o Vite entrega: minificado, com crases, e com nomes de exemplo que vêm dentro das bibliotecas.
        for n in ("modelos/heroi.glb", "som/tiro.ogg", "assets/logo-BWZg8yiI.png", "Build/jogo.data", "modelos/meu heroi.glb", "img/fundo (1).png", "fases/1.txt"):
            (d / n).parent.mkdir(exist_ok=True)
            (d / n).write_bytes(b"x")
        (d / "index.html").write_text("<script>var u='Build';var c={dataUrl:u+'/jogo.data'}</script>")

        def com_js(js, **op):
            (d / "assets" / "Jogo.js").write_text(js)
            return conferir(d, **op)

        bom = ("var l=new URL(`logo-BWZg8yiI.png`,import.meta.url).href;t.load(`./modelos/heroi.glb`);t.setPath(`modelos/`).load(`heroi.glb`,e=>e);t.load(`fase${n}.json`);"
               "s=(t===void 0&&(t=`file.json`));q=[`/px.png`,`/nx.png`];z.load(`basis_transcoder.wasm`);i=`image/*`;this.repo+`/profiles/lista.json`;f=`//cdn.x.com/a.gif`;b+`/fases/1.txt`;h.push(`/`);w='" + "A" * 30 + "AKIA" + "B" * 40 + "'")
        r = com_js(bom)
        assert not r["erros"] and not r["avisos"], f"acusou build correto: {r['erros'] + r['avisos']}"
        r = com_js(CERTO)
        assert not r["erros"] and not r["avisos"], f"o código que o SKILL.md ensina reprovou: {r['erros'] + r['avisos']}"
        # O que o SKILL.md avisa que ele não vê: caminho montado na hora, nome sozinho em lista, extensão rara sem a barra.
        r = com_js("t.load(`modelos/${nome}.glb`);q=['chefe.glb','nave.glb'];t.load('modelos/chefe.vrm');t.load('modelos/o chefe.glb')")
        assert not r["erros"] and not r["avisos"], f"passou a ver o que o SKILL.md diz que não vê: {r['erros'] + r['avisos']}"
        for js, esperado, falha in [("t.load(`/modelos/heroi.glb`)", "caminho absoluto", "caminho absoluto dentro do JavaScript passou sem erro"),
                                    ("e.style.background='url(/assets/logo-BWZg8yiI.png)'", "caminho absoluto", "url() absoluta dentro do JavaScript passou sem erro"),
                                    ("t.load('modelos/Heroi.glb')", "maiúscula", "maiúscula trocada dentro do JavaScript passou sem erro")]:
            assert any(esperado in e for e in com_js(js)["erros"]), falha
        assert com_js(CERTO.replace("import.meta.env.BASE_URL + 'modelos", "'/modelos"))["erros"], "sem o BASE_URL, o caminho absoluto passou"
        for js in ("t.load('/modelos/meu heroi.glb')", "f('x'/2,'/img/fundo (1).png')", "fetch(`/fases/1.txt?v=2`)"):
            assert any("caminho absoluto" in e for e in com_js(js)["erros"]), f"arquivo do build pedido com / passou por causa da extensão, do espaço ou do parêntese: {js}"
        for js in ("t.setPath(`/modelos/`).load(`heroi.glb`)", "this.load.setPath('/modelos')", "d.setDecoderPath('/modelos/')", "this.load.setBaseURL('/')"):
            assert any("caminho absoluto" in e for e in com_js(js)["erros"]), f"pasta absoluta em setPath passou sem erro: {js}"
        r = com_js("c={loader:{path:'/modelos'}}")
        assert not r["erros"] and any("pasta do build" in a for a in r["avisos"]), "pasta absoluta fora de setPath não foi avisada"
        for js in ("t.load(`modelos/chefe.glb`)", "this.load.image(`nave`,`nave.png`)", "this.load.audio('a',['a.ogg'])"):
            r = com_js(js)
            assert not r["erros"] and any("não está no build" in a for a in r["avisos"]), f"arquivo que falta não foi avisado: {js}"
        assert not com_js("t.load(`/modelos/heroi.glb`)", ignorar=["/modelos/*"])["erros"], "--ignorar não ignorou"
        (d / "assets" / "a.css").write_text(""".a{background:url("data:image/svg+xml,%3csvg%20fill='url(%23a)'/%3e")} /* url(velho.png) */""")
        assert not com_js("")["erros"], "acusou SVG embutido ou comentário do CSS"
        (d / "assets" / "fundo (1).png").write_bytes(b"x")
        (d / "assets" / "a.css").write_text(""".a{background:url('fundo (1).png')} .b{background:url( falta.png )} .c{background:url("outro (2).png")}""")
        achados = com_js("")["erros"]
        assert not any("fundo" in e for e in achados), "acusou arquivo com parêntese no nome dentro do CSS"
        assert sum("falta.png" in e or "outro (2).png" in e for e in achados) == 2, "arquivo que falta no CSS passou sem erro"
        (d / "assets" / "a.css").write_text("")
        (d / "index.html").write_text("<style>body{background:url(/som/x.png)}</style><script>new Audio('/som/tiro.ogg')</script>")
        assert len([e for e in conferir(d)["erros"] if "absoluto" in e]) == 2, "caminho absoluto em <style> ou <script> do index.html passou sem erro"

        def rodar(*args):
            with contextlib.redirect_stdout(io.StringIO()) as s:
                codigo = main([str(d), *args])
            return codigo, s.getvalue()

        assert rodar()[0] == 1, "build com caminho absoluto saiu com código 0"
        (d / "index.html").write_text('<script src="https://cdn.exemplo.com/three.js"></script><script src="./assets/Jogo.js"></script>')
        (d / "assets" / "Jogo.js.map").write_text("{}")
        codigo, saida = rodar("--itch")
        assert codigo == 0, f"build que só tem avisos saiu com erro: {saida}"
        assert "depende de cdn.exemplo.com" in saida, "biblioteca carregada de outro site passou sem aviso"
        assert "1 arquivo(s) .map" in saida, "mapa de código passou sem aviso"
        assert "acima da meta" not in saida and "acima da meta de 0.0001 MB" in rodar("--inicial-mb", "0.0001")[1], "a meta de tamanho não foi conferida"
        guardado = dict(ITCH)
        for limite, valor, esperado in (("arquivos", 5, "arquivos; o itch.io aceita 5"), ("total", 1e-5, "extraídos; o itch.io aceita"), ("maior", 1e-6, "tem mais de"), ("caminho", 9, "caminho longo demais")):
            ITCH[limite] = valor
            codigo, saida = rodar("--itch")
            assert codigo == 1 and esperado in saida, f"passou do limite do itch.io sem erro: {limite}"
            assert rodar()[0] == 0, "cobrou limite do itch.io sem --itch"
            ITCH.update(guardado)
        skill = Path(__file__).resolve().parent.parent / "SKILL.md"
        if skill.exists():
            dito = f"{ITCH['arquivos'] // 1000}.{ITCH['arquivos'] % 1000:03} arquivos, {ITCH['total']} MB extraídos, {ITCH['maior']} MB por arquivo e caminho de até {ITCH['caminho']} caracteres"
            assert dito in skill.read_text(encoding="utf-8"), f"o SKILL.md não traz os limites que o script usa: {dito}"
            assert CERTO in skill.read_text(encoding="utf-8"), "o código do SKILL.md não é o que este teste conferiu"
    print("ok")


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("pasta", nargs="?")
    p.add_argument("--itch", action="store_true", help="aplica os limites do itch.io")
    p.add_argument("--inicial-mb", type=float, default=10)
    p.add_argument("--ignorar", action="append", default=[], metavar="CAMINHO", help="não reclama deste caminho; aceita * e pode repetir")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args(argv)
    if a.teste:
        return testar()
    if not a.pasta or not Path(a.pasta).is_dir():
        p.error("informe a pasta do build")
    r = conferir(a.pasta, a.itch, a.inicial_mb, a.ignorar)
    print(f"{r['arquivos']} arquivos, {r['total'] / 1048576:.1f} MB, cerca de {r['compactado'] / 1048576:.1f} MB com gzip")
    for e in r["erros"]:
        print("ERRO ", e)
    for e in sorted(set(r["avisos"])):
        print("AVISO", e)
    return 1 if r["erros"] else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
