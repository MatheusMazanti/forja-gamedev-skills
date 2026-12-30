#!/usr/bin/env python3
"""Confere a origem de cada asset e gera os créditos do jogo.

Uso:
  python3 creditos.py assets/ --registro assets.csv [--saida CREDITOS.md]
  python3 creditos.py --teste

assets.csv, com vírgula ou ponto e vírgula, em UTF-8 ou salvo pelo Excel:
  arquivo     caminho dentro da pasta; aceita padrão (sons/*.wav)
  autor       quem fez
  licenca     identificador SPDX (CC0-1.0, CC-BY-4.0, MIT, OFL-1.1...), propria, comprada, permissao
              ou "termos: nome" para o que tem termos próprios, como banco de sons
  origem      link da página
  ia          sim ou nao
  modificado  nao, ou o que você mudou; obrigatório nas licenças CC BY
  confirmado  quem leu a licença e quando ("Ana 2026-12-29"); obrigatório quando o script pedir leitura

O script reprova licença que não reconhece. Ele organiza a informação; não é orientação jurídica.
"""
import argparse
import contextlib
import csv
import fnmatch
import io
import re
import sys
import tempfile
import unicodedata
from pathlib import Path

ASSETS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".hdr", ".exr", ".ktx2", ".wav", ".ogg", ".mp3", ".m4a", ".flac", ".glb", ".gltf", ".fbx", ".obj", ".ttf", ".otf", ".woff", ".woff2", ".mp4", ".webm"}
COLUNAS = ("arquivo", "autor", "licenca", "origem", "ia")

# A mesma licença aparece escrita de vários jeitos. Primeiro as frases viram siglas, depois sai o que não muda a licença.
FRASES = [(r"\?\w+=\S*", ""), (r"\b(deed|legalcode)\S*|\bnao[ -]adaptad\w*", ""), (r"creative ?commons", "cc"), (r"\bnao[ -]?comercial|\bnon[ -]?commercial\w*", "nc"),
          (r"\bno[ -]?deriv\w*|\bsem[ -]?deriv\w*", "nd"), (r"\bshare[ -]?alike|\bcompartilha\w*[ -]?igual", "sa"), (r"\battribution|\batribuicao", "by"),
          (r"\bpublic ?domain|\bdominio publico", "pd"), (r"\b(gnu )?affero general public", "agpl"), (r"\b(gnu )?lesser general public", "lgpl"),
          (r"\b(gnu )?general public", "gpl"), (r"\bopen font", "ofl"), (r"gplv", "gpl ")]
RUIDO = {"license", "licence", "licenses", "licenca", "version", "versao", "v", "the", "international", "internacional", "unported", "generic", "universal", "dedication", "gnu", "sil", "http", "https", "www", "org"}
CREDITO = {"mit": "MIT", "isc": "ISC", "zlib": "Zlib", "apache 2": "Apache-2.0", "apache 2.0": "Apache-2.0", "bsd 2 clause": "BSD-2-Clause", "bsd 3 clause": "BSD-3-Clause",
           "boost 1.0": "BSL-1.0", "bsl 1.0": "BSL-1.0", "ofl": "OFL-1.1", "ofl 1.1": "OFL-1.1"}
LIVRE = {"mit 0": "MIT-0", "0 bsd": "0BSD", "unlicense": "Unlicense", "wtfpl": "WTFPL"}
VERSOES = {"gpl": ("1.0", "2.0", "3.0"), "lgpl": ("2.0", "2.1", "3.0"), "agpl": ("1.0", "3.0"), "mpl": ("1.0", "1.1", "2.0")}
# Versões da CC BY e os países com texto próprio em cada uma, tirados do repositório cc-legal-tools-data da Creative Commons em 30/12/2026.
CC_BY = {"1.0": "fi il nl", "2.0": "at au be br ca cl de es fr hr it jp kr nl pl tw uk za", "2.1": "au ca es jp",
         "2.5": "ar au bg br ca ch cn co dk es hr hu il in it mk mt mx my nl pe pl pt scotland se si tw za",
         "3.0": "am at au az br ca ch cl cn cr cz de ec ee eg es fr ge gr gt hk hr ie igo it lu nl no nz ph pl pr pt ro rs sg th tw ug us ve vn za", "4.0": ""}
MOTIVO = {"nc": "não permite uso comercial; troque o asset", "nd": "não permite modificar, e recortar ou sincronizar com vídeo já é modificar; troque o asset",
          "versao": "sem a versão; escreva como CC-BY-4.0, porque o link da licença depende dela"}


def sem_acento(t):
    return "".join(c for c in unicodedata.normalize("NFKD", t.casefold()) if not unicodedata.combining(c)).strip()


def identificar(texto):
    """Devolve (identificador, tipo). Tipos: propria, livre, credito, by, ler, nc, nd, versao ou desconhecida."""
    cru = t = sem_acento(texto)
    for de, para in FRASES:
        t = re.sub(de, para, t)
    # Sem repetição: o nome oficial colado do site diz tudo duas vezes, "Attribution 4.0 International (CC BY 4.0)".
    p = [x for x in dict.fromkeys(re.findall(r"[a-z]+|\d+(?:\.\d+)*|\+", t)) if x not in RUIDO]
    tem, chave, versao = set(p), " ".join(p), next((x for x in p if x[0].isdigit()), "")
    if "nc" in tem:
        return texto.strip(), "nc"
    if "nd" in tem:
        return texto.strip(), "nd"
    if "?" in t:  # quem escreveu ainda tem dúvida
        return texto.strip(), "desconhecida"
    if cru in ("propria", "proprio"):
        return "propria", "propria"
    if cru in ("comprada", "permissao") or re.match(r"termos:\s*\w", cru):
        return texto.strip(), "ler"
    if tem & {"0", "zero"} and "cc" in tem and tem <= {"cc", "0", "zero", "1", "1.0", "pd"}:
        return "CC0-1.0", "livre"
    if tem & {"pd", "pdm"} and tem <= {"cc", "pd", "pdm", "mark", "1.0"}:
        return "CC-PDM-1.0", "livre"
    if "by" in tem:
        pais = sorted(tem - {"cc", "by", "sa", versao})  # CC-BY-3.0-US: até a versão 3.0 havia texto próprio de cada país
        if not versao and not pais:
            return texto.strip(), "versao"
        versao += "" if "." in versao else ".0"
        if versao not in CC_BY or len(pais) > 1 or (pais and pais[0] not in CC_BY[versao].split()) or (versao == "2.1" and not pais):
            return texto.strip(), "desconhecida"
        return "-".join(["CC-BY", *(["SA"] if "sa" in tem else []), versao, *(x.upper() for x in pais)]), "ler" if "sa" in tem else "by"
    if chave in CREDITO:
        return CREDITO[chave], "credito"
    if chave in LIVRE:
        return LIVRE[chave], "livre"
    if m := re.fullmatch(r"([al]?gpl|mpl)(?: (\d)(?:\.(\d))?)?( only| or later| \+)?", chave):
        if not m[2]:
            return texto.strip(), "versao"
        if f"{m[2]}.{m[3] or 0}" not in VERSOES[m[1]]:
            return texto.strip(), "desconhecida"
        return f"{m[1].upper()}-{m[2]}.{m[3] or 0}" + {None: "", " only": "-only"}.get(m[4], "-or-later"), "ler"
    return texto.strip(), "desconhecida"


def link(ident):
    """Endereço do texto da licença, ou vazio para o que não é licença pública."""
    if m := re.fullmatch(r"CC-(BY(?:-SA)?)-([\d.]+)(?:-(\w+))?", ident):
        return f"https://creativecommons.org/licenses/{m[1].lower()}/{m[2]}/" + (f"{m[3].lower()}/" if m[3] else "")
    if ident in ("CC0-1.0", "CC-PDM-1.0"):
        return f"https://creativecommons.org/publicdomain/{'zero' if ident == 'CC0-1.0' else 'mark'}/1.0/"
    spdx = ident in {*CREDITO.values(), *LIVRE.values()} or re.match(r"([AL]?GPL|MPL)-\d", ident)
    return f"https://spdx.org/licenses/{ident}.html" if spdx else ""


def ler_registro(caminho):
    """Lê o CSV. O Excel em português grava ponto e vírgula, com BOM ou em cp1252, conforme o tipo escolhido ao salvar."""
    cru = Path(caminho).read_bytes()
    try:
        texto = cru.decode("utf-8-sig")
    except UnicodeDecodeError:
        texto = cru.decode("cp1252", errors="replace")
    cabecalho = texto.split("\n", 1)[0]
    linhas = csv.reader(io.StringIO(texto, newline=""), delimiter=max(",;\t", key=cabecalho.count))
    nomes = [sem_acento(c) for c in next(linhas, [])]
    if faltam := [c for c in COLUNAS if c not in nomes]:
        raise ValueError(f"{caminho}: faltam as colunas {', '.join(faltam)}; a primeira linha tem {', '.join(nomes) or 'nada'}")
    saida = []
    for l in linhas:
        if not any(c.strip() for c in l):
            continue
        if len(l) > len(nomes) and any(l[len(nomes):]):
            raise ValueError(f"{caminho}, linha {linhas.line_num}: colunas demais; ponha entre aspas o texto que tem o separador")
        linha = {**dict.fromkeys((*COLUNAS, "modificado", "confirmado"), ""), **{n: c.strip() for n, c in zip(nomes, l)}}
        saida.append({**linha, "padrao": linha["arquivo"].replace("\\", "/")})
    return saida


def conferir(pasta, registro):
    linhas = ler_registro(registro)
    todos = [f.relative_to(pasta).as_posix() for f in sorted(Path(pasta).rglob("*")) if f.is_file()]
    arqs = [a for a in todos if Path(a).suffix.lower() in ASSETS]
    erros, creditos, ia = [], {}, []
    for a in arqs:
        if not any(fnmatch.fnmatch(a, l["padrao"]) for l in linhas):
            erros.append(f"{a}: sem registro de origem")
    for l in linhas:
        nome, (lic, tipo) = l["arquivo"], identificar(l["licenca"])
        if not fnmatch.filter(todos, l["padrao"]):  # em todos: código também pode ser registrado, para sair nos créditos
            erros.append(f"{nome}: registrado, mas não existe na pasta")
            continue
        if tipo == "desconhecida":
            erros.append(f"{nome}: licença desconhecida '{lic}'; confira a grafia; se ela está certa, leia a licença e escreva 'termos: nome'")
        elif tipo in MOTIVO:
            erros.append(f"{nome}: {lic} {MOTIVO[tipo]}")
        elif tipo == "ler" and not re.search(r"[^\W\d_]{2}.*\d{4}|\d{4}.*[^\W\d_]{2}", l["confirmado"]):
            erros.append(f"{nome}: {lic} precisa de leitura; escreva em 'confirmado' quem leu e quando")
        if "BY" in lic.split("-") and tipo in ("by", "ler"):
            if not (l["autor"] and l["origem"]):
                erros.append(f"{nome}: {lic} exige autor e link")
            if not l["modificado"]:
                erros.append(f"{nome}: {lic} exige dizer se houve mudança; escreva em 'modificado' o que mudou, ou nao")
        if sem_acento(l["ia"]) == "sim":
            ia.append(nome)
        if tipo != "propria":
            mudou = "" if sem_acento(l["modificado"]) in ("", "nao") else l["modificado"]
            creditos.setdefault((l["autor"] or "Autor não informado", lic), []).append((nome, l["origem"], mudou))
    return erros, creditos, ia


def texto(creditos, ia):
    t = ["# Créditos", ""]
    for (autor, lic), itens in sorted(creditos.items()):
        t.append(f"- **{autor}** ({', '.join(filter(None, (lic, link(lic))))})")
        t += [f"  - `{n}`" + (f": {o}" if o else "") + (f" (modificado: {m})" if m else "") for n, o, m in itens]
    if ia:
        t += ["", "## Conteúdo com IA generativa", "", "Declare na loja: " + ", ".join(f"`{n}`" for n in ia) + "."]
    return "\n".join(t) + "\n"


def testar():
    grafias = {  # como as páginas de asset escrevem
        "CC BY 4.0": ("CC-BY-4.0", "by"), "cc-by-4.0": ("CC-BY-4.0", "by"), "Creative Commons Attribution 4.0 International (CC BY 4.0)": ("CC-BY-4.0", "by"),
        "https://creativecommons.org/licenses/by/4.0/deed.pt-br": ("CC-BY-4.0", "by"), "Atribuição 3.0 Não Adaptada": ("CC-BY-3.0", "by"), "CC BY 3.0 US": ("CC-BY-3.0-US", "by"),
        "https://creativecommons.org/licenses/by/4.0/?ref=chooser-v1": ("CC-BY-4.0", "by"),
        "CC BY-SA 3.0": ("CC-BY-SA-3.0", "ler"), "Attribution-ShareAlike 4.0 International": ("CC-BY-SA-4.0", "ler"), "CC-BY": (None, "versao"),
        "CC0": ("CC0-1.0", "livre"), "CC0 1.0 Universal (CC0 1.0) Public Domain Dedication": ("CC0-1.0", "livre"), "Domínio público": ("CC-PDM-1.0", "livre"),
        "GPLv3": ("GPL-3.0", "ler"), "GPL-2.0-or-later": ("GPL-2.0-or-later", "ler"), "GPL 3+": ("GPL-3.0-or-later", "ler"), "GNU General Public License v3.0": ("GPL-3.0", "ler"), "AGPL-3.0-only": ("AGPL-3.0-only", "ler"), "LGPL-2.1": ("LGPL-2.1", "ler"),
        "The MIT License (MIT)": ("MIT", "credito"), "Apache License, Version 2.0": ("Apache-2.0", "credito"), "BSD 3-Clause": ("BSD-3-Clause", "credito"), "SIL Open Font License 1.1": ("OFL-1.1", "credito"),
        "própria": ("propria", "propria"), "comprada": (None, "ler"), "termos: Banco X": (None, "ler"), "GPL": (None, "versao"), "CC BY 4": ("CC-BY-4.0", "by")}
    for g, (ident, tipo) in grafias.items():
        achou = identificar(g)
        assert achou[1] == tipo and ident in (None, achou[0]), f"leu '{g}' como {achou}"
    for g in ("CC BY-NC 4.0", "CC-BY-NC-4.0", "cc by nc sa 4.0", "Attribution-NonCommercial 4.0 International", "Atribuição-NãoComercial 4.0", "https://creativecommons.org/licenses/by-nc/4.0/", "free for non-commercial use", "termos: CC BY-NC 4.0"):
        assert identificar(g)[1] == "nc", f"licença não comercial aprovada: {g}"
    for g in ("CC BY-ND 4.0", "CC-BY-ND-4.0", "Attribution-NoDerivatives 4.0 International"):
        assert identificar(g)[1] == "nd", f"licença que proíbe modificar aprovada: {g}"
    for g in ("Grátis", "free", "royalty free", "livre", "?", "", "uso pessoal", "MIT ou GPL-3.0", "CC BY 4.0, exceto anúncios", "CC BY 4.0 ou", "BSL", "OGA-BY 3.0", "termos:",
              "CC0?", "MIT?", "própria?", "CC BY 4.0?", "CC BY 40", "CC BY 5.0", "CC BY 3.0 ou", "CC BY 4.0 US", "CC BY 2.1", "GPL 9", "LGPL-2.2", "zero", "CC", "domínio público, menos o logotipo", "CC BY 3.0 US BR"):
        assert identificar(g)[1] == "desconhecida", f"licença desconhecida aprovada: {g}"
    assert identificar("CC BY-SA 2.1 JP") == ("CC-BY-SA-2.1-JP", "ler"), "versão que só existe em alguns países foi recusada"
    for ident, url in {"CC0-1.0": "https://creativecommons.org/publicdomain/zero/1.0/", "CC-PDM-1.0": "https://creativecommons.org/publicdomain/mark/1.0/",
                       "CC-BY-3.0-US": "https://creativecommons.org/licenses/by/3.0/us/", "GPL-3.0-only": "https://spdx.org/licenses/GPL-3.0-only.html"}.items():
        assert link(ident) == url, f"link de licença errado: {ident} deu {link(ident)}"
    with tempfile.TemporaryDirectory() as d:
        d = Path(d)
        (d / "a" / "sons").mkdir(parents=True)
        for n in ("heroi.png", "sons/tiro.wav", "sons/pulo.wav", "fonte.ttf"):
            (d / "a" / n).write_bytes(b"x")
        reg, reg2 = d / "r.csv", d / "r2.csv"
        base = ("arquivo,autor,licenca,origem,ia,modificado,confirmado\nheroi.png,Ana,propria,,sim,,\nsons/*.wav,Kenney,CC0,https://kenney.nl,nao,,\n"
                "fonte.ttf,Zé,CC BY 4.0,https://x.y,nao,recorte e cor,\n")
        reg.write_text(base, encoding="utf-8")
        e, c, ia = conferir(d / "a", reg)
        t = texto(c, ia)
        assert ia == ["heroi.png"], f"não listou o que tem IA: {ia}"
        assert not e and "Kenney" in t and "Ana" not in t, e
        assert "https://creativecommons.org/licenses/by/4.0/" in t, "crédito CC BY sem o link da licença"
        assert "modificado: recorte e cor" in t, "crédito CC BY sem dizer o que mudou"
        assert "https://spdx.org/licenses/OFL-1.1.html" == link("OFL-1.1") and link("BSD-3-Clause") and link("MIT") and not link("comprada"), "link de licença errado"

        def erros_com(*troca):
            reg2.write_text(base.replace(*troca), encoding="utf-8")
            return conferir(d / "a", reg2)[0]

        for troca, esperado in [(("CC BY 4.0", "CC BY-NC 4.0"), "comercial"), (("CC BY 4.0", "?"), "desconhecida"), (("Zé,", ","), "autor e link"), (("https://x.y", ""), "autor e link"), (("fonte.ttf", "outra.ttf"), "sem registro"), (("recorte e cor", ""), "houve mudança")]:
            assert any(esperado in x for x in erros_com(*troca)), f"não acusou: {esperado}"
        for lic in ("GPL-3.0", "CC BY-SA 4.0", "comprada"):
            for confirmado in ("", "sim"):
                assert any("precisa de leitura" in x for x in erros_com("CC BY 4.0,https://x.y,nao,recorte e cor,", f"{lic},https://x.y,nao,nao,{confirmado}")), f"{lic} passou sem ninguém confirmar que leu"
            assert not erros_com("CC BY 4.0,https://x.y,nao,recorte e cor,", f"{lic},https://x.y,nao,nao,Ana 2026-12-29"), f"{lic} confirmada por uma pessoa continuou travando o CI"
        (d / "a" / "lib").mkdir()
        (d / "a" / "lib" / "x.js").write_bytes(b"x")
        reg2.write_text(base + "lib/x.js,Zoe,MIT,https://x.y,nao,nao,\n", encoding="utf-8")
        e2, c2, _ = conferir(d / "a", reg2)
        assert not e2 and "Zoe" in texto(c2, []), f"arquivo de código registrado foi dado como inexistente: {e2}"
        assert any("não existe" in x for x in erros_com("fonte.ttf", "sumiu.ttf")), "registro de arquivo que não existe passou"
        excel = base.replace(",", ";").replace("\n", "\r\n") + ";;;;;;\r\n"
        for nome, dados in [("com BOM", b"\xef\xbb\xbf" + base.encode()), ("com ponto e vírgula", b"\xef\xbb\xbf" + excel.encode()), ("em cp1252", excel.encode("cp1252"))]:
            reg2.write_bytes(dados)
            try:
                lido = conferir(d / "a", reg2)
            except (KeyError, ValueError) as erro:
                raise AssertionError(f"não leu o CSV do Excel {nome}: {erro!r}") from erro
            assert lido == (e, c, ia), f"não leu o CSV do Excel {nome}: {lido}"
        for ruim, esperado in [("arquivo,autor\na.png,Ana\n", "faltam as colunas licenca, origem, ia"), (base.replace("recorte e cor,", "recorte, cor, brilho"), "colunas demais")]:
            reg2.write_text(ruim, encoding="utf-8")
            try:
                conferir(d / "a", reg2)
                raise AssertionError(f"aceitou CSV com defeito: {esperado}")
            except ValueError as erro:
                assert esperado in str(erro), erro

        def rodar(*args):
            with contextlib.redirect_stdout(io.StringIO()) as s:
                codigo = main([str(a) for a in args])
            return codigo, s.getvalue()

        arq = d / "CREDITOS.md"
        reg2.write_text(base.replace("CC BY 4.0", "CC BY-NC 4.0"), encoding="utf-8")
        codigo, saida = rodar(d / "a", "--registro", reg2, "--saida", arq)
        assert codigo == 1 and "não permite uso comercial" in saida, "asset reprovado saiu com código 0"
        assert not arq.exists(), "gerou os créditos com asset reprovado"
        assert rodar(d / "a", "--registro", reg, "--saida", arq)[0] == 0 and "Zé" in arq.read_text(encoding="utf-8"), "não gravou os créditos"
        assert "Declare na loja: `heroi.png`." in arq.read_text(encoding="utf-8"), "os créditos não dizem o que declarar na loja"
        skill = Path(__file__).resolve().parent.parent / "SKILL.md"
        if skill.exists():
            conferir_texto(skill.read_text(encoding="utf-8"), d, rodar)
    print("ok")


def conferir_texto(skill, d, rodar):
    """O exemplo e a lista de licenças do SKILL.md valem o que o script faz hoje."""
    lista = re.search(r"O script conhece (.+?)\. O resto", skill)[1]
    for nome in re.split(r", | e ", lista):
        lic = {"CC BY": "CC BY 4.0", "CC BY-SA": "CC BY-SA 4.0", "GPL": "GPL-3.0-only", "LGPL": "LGPL-3.0-only", "AGPL": "AGPL-3.0-only", "MPL": "MPL-2.0"}.get(nome, nome)
        assert identificar(lic)[1] in ("livre", "credito", "by", "ler"), f"o SKILL.md diz que o script conhece {nome}, e ele deu {identificar(lic)}"
    exemplo = d / "exemplo"
    (exemplo / "sons").mkdir(parents=True)
    tabela = re.search(r"```text\n(arquivo,.+?)```", skill, re.S)[1]
    for linha in tabela.splitlines()[1:]:
        (exemplo / linha.split(",")[0].replace("*", "tiro")).write_bytes(b"x")
    (d / "exemplo.csv").write_text(tabela, encoding="utf-8")
    codigo, saida = rodar(exemplo, "--registro", d / "exemplo.csv")
    assert codigo == 0 and "0 erro(s), 1 item(ns) com IA" in saida, f"o assets.csv do SKILL.md não passa: {saida}"


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("pasta", nargs="?")
    p.add_argument("--registro", default="assets.csv")
    p.add_argument("--saida")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args(argv)
    if a.teste:
        return testar()
    if not a.pasta:
        p.error("informe a pasta de assets")
    try:
        erros, creditos, ia = conferir(a.pasta, a.registro)
    except (OSError, ValueError) as erro:
        p.error(str(erro))
    for e in erros:
        print("ERRO ", e)
    if a.saida and not erros:
        Path(a.saida).write_text(texto(creditos, ia), encoding="utf-8")
        print(f"créditos em {a.saida}")
    print(f"{len(erros)} erro(s), {len(ia)} item(ns) com IA")
    return 1 if erros else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
