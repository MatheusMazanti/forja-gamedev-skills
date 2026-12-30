#!/usr/bin/env python3
"""Confere arquivos de tradução de jogo e gera a pseudolocalização. Só biblioteca padrão, Python 3.10 ou mais novo.

Lê JSON (um arquivo por idioma: pt-BR.json), CSV do Godot (uma coluna por idioma), CSV exportado do pacote Localization da Unity e PO.

  python3 traducao.py conferir textos/                         todos os idiomas da pasta contra a origem (pt-BR)
  python3 traducao.py conferir textos/ --origem en --fonte ja=NotoSansJP.ttf,Principal.ttf --fonte ru=Principal.ttf
  python3 traducao.py pseudo textos/pt-BR.json --saida textos/qps.json --mais 40
  python3 traducao.py letras textos/ --idioma ja --saida letras-ja.txt      quais caracteres a fonte precisa ter
  python3 traducao.py --teste

ERRO sai com código 1: chave que falta ou repetida, variável ou marcação trocada, plural incompleto para o idioma, texto acima do limite, caractere fora da fonte.
AVISO não muda o código de saída: chave sobrando, texto igual ao da origem, espaço nas pontas, forma de plural que o idioma não usa.

Limite e recado para quem traduz: notas.json ({"menu.jogar": {"max": 12, "nota": "botão"}}), colunas _max e _nota no CSV, ou "#. max: 12" no PO.
"""
import argparse
import csv
import io
import json
import re
import struct
import sys
import tempfile
import unicodedata
from collections import Counter
from pathlib import Path

CATEGORIAS = ("zero", "one", "two", "few", "many", "other")
# Formas que um número inteiro usa em cada idioma. Origem: CLDR 48, common/supplemental/plurals.xml (unicode-org/cldr), aberto em 30/12/2026.
# Em pt, es, fr, it e ca existe também "many", só para milhões redondos: é opcional aqui.
_PLURAIS = {
    "other": "ja ko zh th vi id ms my lo",
    "one other": "en de nl sv da nb nn no fi et el hu tr bg hi bn fa ur sw eu az ka kk uz sq hy af is mk ta te mr gu kn ml ne si am zu eo pt es fr it ca gl fil",
    "one two other": "he",
    "one few other": "cs sk hr sr bs ro lt",
    "zero one other": "lv",
    "one few many": "ru uk be pl",
    "one two few other": "sl",
    "one two few many other": "ga",
    "zero one two few many other": "ar cy",
}
PLURAIS = {idioma: formas.split() for formas, idiomas in _PLURAIS.items() for idioma in idiomas.split()}
MILHAO = {"pt", "es", "fr", "it", "ca", "gl"}
SO_FRACAO = {"ru", "uk", "be", "pl"}  # neles, "other" só serve a número quebrado (1,5)
FORMAS_NO_GODOT = {"he": 2, "ga": 3}  # core/string/locales.h do Godot 4.8: a regra de fábrica difere do CLDR nestes
# Na Smart String quem conta é o pacote: Runtime/Smart Format/Utilities/PluralRules.cs do com.unity.localization 1.5.14 (needle-mirror/com.unity.localization), aberto em 30/12/2026.
FORMAS_NA_UNITY = {"he": 2, "lo": 2, "ga": 3, **dict.fromkeys("hu fa az ka kn uz hy mk si".split(), 1)}  # onde difere do CLDR. Os quatro últimos não têm regra: plural neles dá erro
SEM_FORMA_DE_ZERO = {"fr", "hi", "am", "fil"}  # nestes, 0 e 1 usam a primeira forma. Nos outros de duas, uma terceira na frente vale para zero
# Formas que valem para mais de um número, e por isso não podem calar o {n}: em russo, "one" é 1, 21, 31...
VARIOS_NUMEROS = {"zero": {"lv"}, "one": set("ru uk be hr sr bs lt lv sl is mk fil".split()), "two": {"sl"}}
ZERO_E_UM = set("pt fr hi bn fa gu kn am zu hy si".split())  # "one" é também o zero. O português de Portugal é exceção: lá, zero é "other"

PRINTF = re.compile(r"(?<![\d}])%(?:\d+\$)?[-+0#]*\d*(?:\.\d+)?[sdifuxXc]")  # "50% de" e "100%-ige" são porcentagem, e não variável
ESPACO = " \t\n"  # o espaço que não quebra (U+00A0) fica de fora: é o separador de milhar do russo e do francês
MARCACAO = re.compile(r"\[/?[a-z_]+(?:[= ][^\]\n]*)?\]|</?[A-Za-z][^<>\n]*>")
ETIQUETAS = set("""b i u s p br hr lb rb code url img font font_size font_name color bgcolor fgcolor outline_size outline_color center left right fill indent ol ul li lang
    table cell hint wave tornado shake fade rainbow pulse dropcap opentype_features size sup sub mark align alpha sprite style link nobr lowercase uppercase smallcaps
    allcaps cspace mspace voffset width margin line-height line-indent pos rotate gradient material space noparse page""".split())  # BBCode do Godot e rich text da Unity


def base(idioma):
    return re.split(r"[-_]", idioma)[0].lower()


# ---------- leitura: {idioma: {chave: texto ou {forma: texto}}} e notas {chave: {"max": n, "nota": "..."}}

class Textos:
    def __init__(self):
        self.idiomas, self.notas, self.formas_pedidas, self.problemas = {}, {}, {}, []

    def por(self, idioma, chave, valor):
        textos = self.idiomas.setdefault(idioma.replace("_", "-"), {})
        if chave in textos:
            self.problemas.append(("ERRO", idioma, chave, "aparece duas vezes: só a última vale"))
        textos[chave] = valor


def e_mensagem(v):
    """{"one": ..., "other": ...} é uma frase com plural; {"por": "genero", "f": ...} escolhe pelo valor de uma variável. O resto é grupo de chaves."""
    return isinstance(v, dict) and all(isinstance(x, str) for x in v.values()) and ("por" in v or bool(v) and all(k in CATEGORIAS or k.startswith("=") for k in v))


def sem_repetir(pares):
    """O json do Python fica com a última chave repetida, sem avisar."""
    grupo = dict(pares)
    if len(grupo) < len(pares):
        raise ValueError(f"chave repetida no mesmo grupo: {Counter(k for k, _ in pares).most_common(1)[0][0]}")
    return grupo


def ler_json(t, arq, dados=None, idioma=None, prefixo=""):
    if dados is None:
        dados = json.loads(arq.read_text(encoding="utf-8-sig"), object_pairs_hook=sem_repetir)
        if not isinstance(dados, dict):
            raise ValueError('a raiz precisa ser um grupo de chaves: {"menu.jogar": "Jogar"}')
        if arq.stem == "notas":
            if ruim := [k for k, v in dados.items() if not isinstance(v, dict) or not isinstance(v.get("max", 0), int)]:
                raise ValueError(f'{ruim[0]}: a nota é {{"max": 12, "nota": "botão"}}, com max em número')
            t.notas.update(dados)
            return
    for k, v in dados.items():
        if not isinstance(v, (str, dict)):
            raise ValueError(f"{prefixo}{k} não é texto: {v}")
        if isinstance(v, dict) and not e_mensagem(v):
            if reservados := [x for x in v if x in (*CATEGORIAS, "por") or x.startswith("=")]:  # idiomas.mjs leria o grupo inteiro como um plural
                t.problemas.append(("ERRO", idioma or arq.stem, f"{prefixo}{k}", f"grupo com nome reservado: {', '.join(reservados)}"))
            ler_json(t, arq, v, idioma or arq.stem, f"{prefixo}{k}.")
        else:
            t.por(idioma or arq.stem, prefixo + k, v)


def ler_csv(t, arq):
    texto = arq.read_text(encoding="utf-8-sig")
    cabeca = texto.split("\n", 1)[0]
    linhas = [x for x in csv.reader(io.StringIO(texto), delimiter=max(",;\t", key=cabeca.count)) if any(x)]
    if not linhas:
        raise ValueError("está vazio")
    colunas, extras, tabela = {}, {}, ""
    for i, nome in enumerate(linhas[0]):
        unity = re.search(r"\(([A-Za-z]{2,3}(?:-\w+)*)\)$", nome)
        if nome.startswith(("_", "?")):
            extras[nome.lower()] = i
        elif unity:
            colunas[i], tabela = unity.group(1), f"{arq.stem}/"  # na Unity, cada arquivo é uma tabela, e a mesma chave pode existir em duas
        elif i and nome != "Id" and not nome.endswith("Comments"):
            colunas[i] = nome
    chave, plural = None, extras.get("?plural")
    for x in linhas[1:]:
        x += [""] * (len(linhas[0]) - len(x))
        if x[0].lower() == "?pluralrule":
            t.formas_pedidas.update({colunas[i].replace("_", "-"): int(re.search(r"\d+", x[i]).group()) for i in colunas if x[i]})
            continue
        if x[0]:
            contexto = x[extras["?context"]] if "?context" in extras else ""
            chave, com_plural = tabela + x[0] + (f"|{contexto}" if contexto else ""), plural is not None and bool(x[plural])
            if x[extras["_max"]] if "_max" in extras else "":
                t.notas.setdefault(chave, {})["max"] = int(x[extras["_max"]])
        for i, idioma in colunas.items():
            if com_plural:  # as formas descem, uma por linha, com a chave vazia
                t.idiomas.setdefault(idioma.replace("_", "-"), {}).setdefault(chave, []).extend([x[i]] if x[i] else [])
            elif x[0]:
                t.por(idioma, chave, x[i])


def ler_po(t, arq):
    texto, idioma = arq.read_text(encoding="utf-8-sig"), arq.stem
    for bloco in re.split(r"\n\s*\n", texto):
        campos, atual, limite = {}, None, None
        for linha in bloco.splitlines():
            m = re.match(r'(msgctxt|msgid_plural|msgid|msgstr(?:\[\d+\])?)\s+"(.*)"\s*$', linha)
            if m:
                atual, campos[m.group(1)] = m.group(1), m.group(2)
            elif linha.startswith('"') and atual:
                campos[atual] += linha.strip()[1:-1]
            elif n := re.match(r"#\.\s*max:\s*(\d+)", linha):
                limite = int(n.group(1))
        if "msgid" not in campos:
            continue
        campos = {k: re.sub(r"\\(.)", lambda m: {"n": "\n", "t": "\t"}.get(m.group(1), m.group(1)), v) for k, v in campos.items()}
        if not campos["msgid"]:
            idioma = (re.search(r"^Language:\s*(\S+)", campos["msgstr"], re.M) or [0, idioma])[1]
            if n := re.search(r"nplurals\s*=\s*(\d+)", campos["msgstr"]):
                t.formas_pedidas[idioma.replace("_", "-")] = int(n.group(1))
            continue
        chave = campos["msgid"] + (f"|{campos['msgctxt']}" if "msgctxt" in campos else "")
        if limite:
            t.notas.setdefault(chave, {})["max"] = limite
        if re.search(r"^#,.*\bfuzzy\b", bloco, re.M):
            t.problemas.append(("ERRO", idioma, chave, "marcada como fuzzy: gettext e Godot não a leem, e o jogo mostra a chave"))
        t.por(idioma, chave, [v for k, v in campos.items() if k.startswith("msgstr[")] if "msgid_plural" in campos else campos["msgstr"])


def ler(caminhos):
    t = Textos()
    leitores = {".json": ler_json, ".csv": ler_csv, ".po": ler_po}
    for c in map(Path, caminhos):
        for arq in sorted(x for x in c.rglob("*") if x.suffix in leitores) if c.is_dir() else [c]:
            if arq.suffix not in leitores or not arq.exists():
                raise SystemExit(f"{arq}: não existe, ou não é .json, .csv nem .po")
            try:
                leitores[arq.suffix](t, arq)
            except UnicodeDecodeError:
                raise SystemExit(f"{arq}: não está em UTF-8. O Excel grava em ANSI: escolha 'CSV UTF-8' ao salvar")
            except ValueError as e:
                raise SystemExit(f"{arq}: {e}")
    return t


# ---------- o que não pode mudar de um idioma para o outro

def blocos(texto):
    """Os grupos {…} de fora, contando os que ficam dentro: {n:plural:{} moeda|{} moedas} é um só."""
    saida, fundo, comeco = [], 0, 0
    for i, c in enumerate(texto):
        if c == "{":
            comeco, fundo = (i if fundo == 0 else comeco), fundo + 1
        elif c == "}" and fundo:
            fundo -= 1
            if not fundo:
                saida.append((comeco, i + 1))
    return saida


def variaveis(texto):
    """{nome}, {n:plural:...} e %d viram uma contagem. Dentro das alternativas de um plural, as variáveis de lá também contam."""
    nomes = set()
    for a, b in blocos(texto):
        nome, _, resto = texto[a + 1:b - 1].partition(":")
        if nome:
            nomes.add("{" + nome.strip() + "}")
        nomes |= {x for x in variaveis(resto) if x.startswith("{")}
    return nomes | set(PRINTF.findall(texto.replace("%%", "")))


def etiquetas(texto):
    """[(começo, fim, nome)] do que é marcação: a que a engine conhece, a que tem valor e a que abre e fecha. "[vazio]" e "<Enter>" são texto."""
    achadas = [(*m.span(), re.split(r"[= ]", m.group().strip("[]<>"))[0]) for m in MARCACAO.finditer(texto)]
    nomes = {n for _, _, n in achadas}
    return [(a, b, n) for a, b, n in achadas if n.strip("/").lower() in ETIQUETAS or "=" in texto[a:b] or {n.strip("/"), "/" + n.strip("/")} <= nomes]


def marcas(texto):
    return Counter(n for _, _, n in etiquetas(texto))


def sem_etiquetas(texto):
    for a, b, _ in reversed(etiquetas(texto)):
        texto = texto[:a] + texto[b:]
    return texto


def alternativas(texto):
    """Quantas formas tem cada plural de Smart String da Unity, também o de dentro de outra escolha: {n:plural:a|b|c} -> 3."""
    for a, b in blocos(texto):
        dentro = texto[a + 1:b - 1]
        if m := re.match(r"[^:{}]*:(?:plural|p)(?:\([^)]*\))?:", dentro):
            solto = dentro[m.end():]
            for x, y in reversed(blocos(solto)):
                solto = solto[:x] + solto[y:]
            yield solto.count("|") + 1
        yield from alternativas(dentro.partition(":")[2])


def comprimento(texto):
    """Larguras, e não caracteres: letra de CJK ocupa duas, acento combinado nenhuma, e variável conta 3."""
    texto = PRINTF.sub("000", sem_etiquetas(texto))
    for a, b in reversed(blocos(texto)):
        texto = texto[:a] + "000" + texto[b:]
    return sum(0 if unicodedata.combining(c) else 2 if unicodedata.east_asian_width(c) in "WF" else 1 for c in texto)


# ---------- fonte: quais caracteres ela desenha

def letras_da_fonte(caminho):
    """Lê a tabela cmap de um TTF, OTF ou TTC. Diz que caracteres existem, e não se estão bonitos."""
    d = Path(caminho).read_bytes() if Path(caminho).exists() else b""
    if d[:4] not in (b"\0\1\0\0", b"OTTO", b"true", b"ttcf"):
        raise SystemExit(f"{caminho}: não existe, ou não é TTF, OTF nem TTC. WOFF precisa ser convertido antes")
    inicio = struct.unpack(">I", d[12:16])[0] if d[:4] == b"ttcf" else 0
    tabelas = {d[p:p + 4]: struct.unpack(">I", d[p + 8:p + 12])[0] for p in range(inicio + 12, inicio + 12 + 16 * struct.unpack(">H", d[inicio + 4:inicio + 6])[0], 16)}
    c, tem = tabelas[b"cmap"], set()
    for i in range(struct.unpack(">H", d[c + 2:c + 4])[0]):
        plataforma, codigo, onde = struct.unpack(">HHI", d[c + 4 + i * 8:c + 12 + i * 8])
        s = c + onde
        formato = struct.unpack(">H", d[s:s + 2])[0]
        if plataforma not in (0, 3) or (plataforma == 3 and codigo not in (1, 10)):
            continue
        if formato == 4:
            n = struct.unpack(">H", d[s + 6:s + 8])[0] // 2
            le = lambda p: struct.unpack(f">{n}H", d[p:p + 2 * n])
            fins, comecos, somas, saltos = le(s + 14), le(s + 16 + 2 * n), le(s + 16 + 4 * n), le(s + 16 + 6 * n)
            for k in range(n):
                for letra in range(comecos[k], min(fins[k], 0xFFFE) + 1):
                    p = s + 16 + 6 * n + 2 * k + saltos[k] + 2 * (letra - comecos[k])
                    glifo = struct.unpack(">H", d[p:p + 2])[0] if saltos[k] else (letra + somas[k]) % 65536
                    if glifo:
                        tem.add(letra)
        elif formato == 12:
            for k in range(struct.unpack(">I", d[s + 12:s + 16])[0]):
                a, b, glifo = struct.unpack(">III", d[s + 16 + 12 * k:s + 28 + 12 * k])
                tem.update(range(a + (glifo == 0), b + 1))
        elif formato == 6:
            a, n = struct.unpack(">HH", d[s + 6:s + 10])
            tem.update(a + k for k, g in enumerate(struct.unpack(f">{n}H", d[s + 10:s + 10 + 2 * n])) if g)
    return tem


def letras(textos):
    """Caracteres que a fonte precisa desenhar. Controle, espaço e marca de direção não têm desenho."""
    return {ord(c) for x in textos for c in sem_etiquetas(x) if unicodedata.category(c) not in ("Cc", "Cf", "Zs", "Zl", "Zp")}


# ---------- conferência

def formas(valor, idioma=""):
    """[(nome da forma, texto)] de qualquer jeito de guardar: texto só, plural por nome, escolha por variável ou lista do PO e do CSV."""
    if isinstance(valor, str):
        return [("", valor)]
    if isinstance(valor, dict):
        return [(k, v) for k, v in valor.items() if k != "por"]
    nomes = ["one", "other", "zero"] if base(idioma) == "lv" else PLURAIS.get(base(idioma), [])  # a lista segue a ordem do CLDR, menos em letão
    return [(nomes[i] if len(nomes) == len(valor) else f"[{i}]", v) for i, v in enumerate(valor)]


def conta(valor):
    """A frase muda com a quantidade? Vale o plural por nome, o do PO e do CSV, e o de dentro de uma Smart String."""
    return isinstance(valor, list) or isinstance(valor, dict) and "por" not in valor or any(any(alternativas(x)) for _, x in formas(valor))


def e_falso(textos):
    """Pseudolocalização: toda frase entre colchetes. Ela é maior de propósito, e o limite de tamanho não vale."""
    frases = [x for v in textos.values() for _, x in formas(v) if pseudo(x) != x]
    return bool(frases) and all(x[0] + x[-1] == "[]" for x in frases)


def achar_idioma(t, idioma, opcao):
    """Idioma escrito errado na linha de comando não pode virar conferência que passa sem conferir."""
    if idioma.replace("_", "-") not in t.idiomas:
        raise SystemExit(f"{opcao} {idioma}: não há esse idioma. Há: {', '.join(sorted(t.idiomas)) or 'nenhum'}.")
    return idioma.replace("_", "-")


def conferir(t, origem="pt-BR", fontes=None):
    """Devolve [(gravidade, idioma, chave, recado)]."""
    achados = list(t.problemas)
    origem = achar_idioma(t, origem, "--origem")
    fonte_de = {achar_idioma(t, i, "--fonte"): set().union(*(letras_da_fonte(f) for f in fs)) for i, fs in (fontes or {}).items()}
    principal = t.idiomas[origem]
    for idioma, declaradas in t.formas_pedidas.items():
        certas = FORMAS_NO_GODOT.get(base(idioma), len(PLURAIS.get(base(idioma), [])))
        if declaradas < certas:
            achados.append(("ERRO", idioma, "Plural-Forms", f"declara {declaradas} forma(s), e {base(idioma)} usa {certas}: cabeçalho copiado de outro idioma?"))
    for idioma, textos in sorted(t.idiomas.items()):
        nota = lambda g, chave, recado: achados.append((g, idioma, chave, recado))
        for chave in principal.keys() - textos.keys():
            nota("ERRO", chave, "falta a chave")
        for chave in textos.keys() - principal.keys():
            nota("AVISO", chave, "sobra: não existe na origem")
        lingua, falso = base(idioma), e_falso(textos)
        esperadas = PLURAIS.get(lingua)
        for chave, valor in textos.items():
            lista, de_origem = formas(valor, idioma), formas(principal.get(chave, valor), origem)
            if not lista or any(not x.strip(ESPACO) for _, x in lista):
                nota("ERRO", chave, "está vazia")
                continue
            if isinstance(valor, dict) and "por" in valor:
                if "other" not in valor:
                    nota("ERRO", chave, "falta a opção 'other', para o valor que ninguém previu")
            elif isinstance(valor, dict) and esperadas:
                falta = [f for f in esperadas if f not in valor]
                if falta:
                    nota("ERRO", chave, f"plural incompleto: {lingua} usa também {', '.join(falta)}")
                if lingua in SO_FRACAO and "other" not in valor:
                    nota("AVISO", chave, "falta 'other', usada por número quebrado (1,5)")
                inutil = [f for f in valor if f in CATEGORIAS and f not in esperadas + ["other"] and not (f == "many" and lingua in MILHAO)]
                if inutil:
                    nota("AVISO", chave, f"{lingua} nunca usa a forma {', '.join(inutil)}")
            elif isinstance(valor, list):
                quantas = t.formas_pedidas.get(idioma) or FORMAS_NO_GODOT.get(lingua) or (len(esperadas) if esperadas else len(valor))
                if len(valor) != quantas:
                    nota("ERRO", chave, f"plural com {len(valor)} forma(s): {lingua} usa {quantas}")
            na_unity = any(any(alternativas(x)) for _, x in [*lista, *de_origem])
            certas = FORMAS_NA_UNITY.get(lingua, len(esperadas or [])) if na_unity else len(esperadas or [])
            if certas > 1 and not conta(valor) and conta(principal.get(chave, valor)):
                nota("ERRO", chave, "a origem conta, e esta frase não: 1 e 5 saem iguais. Se ela serve para os dois, repita-a em cada forma")
            pedidas = set().union(*(variaveis(x) for _, x in de_origem))
            limite = t.notas.get(chave, {}).get("max")
            for forma, x in lista:
                onde = f"{chave}{f' {forma}' if forma else ''}"
                tem = variaveis(x)
                # "Uma moeda" e "ninguém" podem calar o número. Forma que vale para vários números, não.
                no_zero = forma == "one" and lingua in ZERO_E_UM and idioma != "pt-PT" and "=0" not in valor and f"{chave}_ZERO" not in textos
                pode_calar = forma.startswith("=") or (forma in VARIOS_NUMEROS and lingua not in VARIOS_NUMEROS[forma] and not no_zero)
                falta = pedidas - tem if not pode_calar else {v for v in pedidas - tem if v not in ("{n}", "%d")}
                if falta or tem - pedidas:
                    partes = [f"falta {', '.join(sorted(falta))}"] * bool(falta) + [f"a origem não tem {', '.join(sorted(tem - pedidas))}"] * bool(tem - pedidas)
                    partes += [f"em {lingua}, zero também usa esta forma: ponha o número, ou escreva a frase de zero"] * bool(no_zero and falta & {"{n}", "%d"})
                    nota("ERRO", onde, f"variável trocada: {'; '.join(partes)}")
                if marcas(x) not in [marcas(o) for _, o in de_origem]:
                    nota("ERRO", onde, "marcação ([b], <i>...) diferente da origem")
                for n in alternativas(x):
                    if certas == 1:
                        nota("ERRO", onde, f"plural com {n} forma(s): em {lingua} o pacote da Unity não conta. Escreva a frase sem {{n:plural:…}}")
                    elif certas and n != certas and not (certas == 2 and n == 3 and lingua not in SEM_FORMA_DE_ZERO):
                        nota("ERRO", onde, f"plural com {n} forma(s): {lingua} usa {certas}")
                if limite and not falso and comprimento(x) > limite:
                    nota("ERRO", onde, f"{comprimento(x)} de largura, e o limite é {limite}")
                if x != x.strip(ESPACO):
                    nota("AVISO", onde, "espaço no começo ou no fim: sinal de frase montada em pedaços")
            if idioma != origem and valor == principal.get(chave) and comprimento(lista[0][1]) > 3 and any(c.isalpha() for c in re.sub(r"\{[^}]*\}", "", lista[0][1])):
                nota("AVISO", chave, "igual à origem: falta traduzir?")
            if idioma == origem and len(PRINTF.findall(" ".join(x for _, x in lista[-1:]))) > 1:
                nota("AVISO", chave, "duas variáveis sem nome: quem traduz não pode trocar a ordem. Use {nome}")
        if idioma in fonte_de:
            fora = letras(x for v in textos.values() for _, x in formas(v)) - fonte_de[idioma]
            if fora:
                nota("ERRO", "(fonte)", f"{len(fora)} caractere(s) sem desenho: {''.join(chr(c) for c in sorted(fora)[:40])}")
    return sorted(achados, key=lambda a: (a[0] != "ERRO", a[1], a[2]))


# ---------- pseudolocalização

ACENTOS = str.maketrans("aeiouycnszAEIOUYCNSZ", "áéîöüýçñšžÁÉÎÖÜÝÇÑŠŽ")


def pseudo(texto, mais=40, rtl=False):
    """[Jógáŕ ~~~]: mostra texto que não passa pela tradução, caixa apertada e fonte sem acento. Variável e marcação saem intactas."""
    fixos = sorted(blocos(texto) + [m.span() for m in PRINTF.finditer(texto)] + [(a, b) for a, b, _ in etiquetas(texto)])
    if not any(c.isalpha() and not any(a <= i < b for a, b in fixos) for i, c in enumerate(texto)):
        return texto  # separador de milhar e molde de data não são frases
    saida, fim = [], 0
    vira = (lambda s: f"\u202e{s}\u202c" if s.strip() else s) if rtl else (lambda s: s)
    for a, b in fixos:
        if a >= fim:
            saida += [vira(texto[fim:a].translate(ACENTOS)), texto[a:b]]
            fim = b
    saida.append(vira(texto[fim:].translate(ACENTOS)))
    if comprimento(texto) <= 10:
        mais = max(mais, 100)  # texto curto é o que mais cresce na tradução
    extra = max(0, round(comprimento(texto) * mais / 100) - 2)  # os colchetes já valem 2
    enchimento = "".join(" " if i % 6 == 0 else "~" for i in range(extra))  # em grupos, para poder quebrar a linha como texto de verdade
    return f"[{''.join(saida)}{enchimento}]"


def gravar(caminho, texto):
    try:
        Path(caminho).write_text(texto, encoding="utf-8", newline="")
    except OSError as e:
        raise SystemExit(f"{caminho}: não deu para gravar ({e.strerror}). A pasta existe?")


def gerar_pseudo(origem, saida, mais, rtl, idioma):
    muda = lambda v: pseudo(v, mais, rtl) if isinstance(v, str) else {k: x if k == "por" else muda(x) for k, x in v.items()}
    t = ler([origem])  # as mesmas recusas da conferência
    if Path(origem).is_dir() or not t.idiomas:
        raise SystemExit(f"{origem}: precisa ser um arquivo com textos")
    if Path(origem).suffix == ".json":
        return gravar(saida, json.dumps(muda(json.loads(Path(origem).read_text(encoding="utf-8-sig"))), ensure_ascii=False, indent=2) + "\n")
    f = io.StringIO()  # CSV do Godot: uma coluna, com um idioma que o jogo não usa
    w = csv.writer(f)
    w.writerow(["keys", "?plural", idioma])
    for chave, valor in next(iter(t.idiomas.values())).items():
        lista = [muda(x) for _, x in formas(valor)]
        w.writerow([chave, chave if len(lista) > 1 else "", lista[0]])
        w.writerows(["", "", x] for x in lista[1:])
    gravar(saida, f.getvalue())


def ler_fontes(opcoes):
    """["ja=Principal.ttf,NotoSansJP.ttf"] vira {"ja": ["Principal.ttf", "NotoSansJP.ttf"]}."""
    if ruim := [x for x in opcoes if not re.fullmatch(r"[^=]+=.+", x)]:
        raise SystemExit(f"--fonte {ruim[0]}: escreva IDIOMA=ARQUIVO, como ja=NotoSansJP.ttf")
    return {i: fs.split(",") for i, _, fs in (x.partition("=") for x in opcoes)}


# ---------- autoteste

def _fonte_de_teste(faixas, formato):
    """Um arquivo sfnt mínimo, só com a tabela cmap."""
    if formato == 4:
        s = [*sorted(faixas), (0xFFFF, 0xFFFF)]
        n = len(s)
        corpo = struct.pack(f">{n}H", *(b for _, b in s)) + b"\0\0" + struct.pack(f">{n}H", *(a for a, _ in s)) + struct.pack(f">{n}H", *((1 - a) % 65536 if a != 0xFFFF else 1 for a, _ in s)) + b"\0\0" * n
        sub = struct.pack(">HHHHHHH", 4, 14 + len(corpo), 0, 2 * n, 0, 0, 0) + corpo
    else:
        sub = struct.pack(">HHIII", 12, 0, 16 + 12 * len(faixas), 0, len(faixas)) + b"".join(struct.pack(">III", a, b, 1) for a, b in sorted(faixas))
    cmap = struct.pack(">HHHHI", 0, 1, 3, 1 if formato == 4 else 10, 12) + sub
    return struct.pack(">IHHHH", 0x00010000, 1, 16, 0, 0) + b"cmap" + struct.pack(">III", 0, 28, len(cmap)) + cmap


def testar():
    with tempfile.TemporaryDirectory() as d:
        p = Path(d)

        def achar(arquivos, **k):
            pasta = Path(tempfile.mkdtemp(dir=d))
            for nome, conteudo in arquivos.items():
                (pasta / nome).write_text(conteudo if isinstance(conteudo, str) else json.dumps(conteudo, ensure_ascii=False), encoding="utf-8")
            return [f"{g} {i} {c}: {r}" for g, i, c, r in conferir(ler([pasta]), **k)]

        def pega(arquivos, trecho, caso, **k):
            lista = achar(arquivos, **k)
            assert any(trecho in x for x in lista), f"{caso}: {lista}"

        pt = {"menu": {"jogar": "Jogar"}, "loja": {"moedas": {"one": "{n} moeda", "other": "{n} moedas"}, "achou": "{quem} achou {item}"}}
        ru = {"menu": {"jogar": "Играть"}, "loja": {"moedas": {"one": "{n} монета", "few": "{n} монеты", "many": "{n} монет", "other": "{n} монеты"}, "achou": "{item}: нашёл {quem}"}}
        assert achar({"pt-BR.json": pt, "ru.json": ru}) == [], f"arquivo certo foi reprovado: {achar({'pt-BR.json': pt, 'ru.json': ru})}"

        def com(idioma, **trocas):
            novo = json.loads(json.dumps(ru if idioma == "ru" else pt))
            for k, v in trocas.items():
                novo["loja"][k] = v
            return {"pt-BR.json": pt, f"{idioma}.json": novo}

        sem = json.loads(json.dumps(ru))
        del sem["menu"]
        pega({"pt-BR.json": pt, "ru.json": sem}, "ERRO ru menu.jogar: falta a chave", "não viu a chave que falta")
        pega(com("ru", achou="{item}: нашёл {quien}"), "falta {quem}; a origem não tem {quien}", "não viu a variável trocada")
        pega(com("ru", moedas={"one": "{n} монета", "other": "{n} монет"}), "ru usa também few, many", "não viu o plural incompleto")
        pega(com("ru", moedas={"one": "одна монета", "few": "{n} монеты", "many": "{n} монет"}), "loja.moedas one: variável trocada", "deixou passar 'uma moeda' em russo, onde 21 também é one")
        assert not any("one:" in x for x in achar(com("en", moedas={"one": "one coin", "other": "{n} coins"}))), "reclamou de 'one coin' em inglês"
        pega(com("ja", moedas={"one": "{n}枚", "other": "{n}枚"}), "AVISO ja loja.moedas: ja nunca usa a forma one", "não viu a forma inútil")
        solta = {"pt-BR.json": {"m": {"one": "{n} moeda", "other": "{n} moedas"}}}
        for idioma, frase, certo in (("en", "{n} coins", False), ("ru", "{n} монет", False), ("ja", "コイン{n}枚", True)):
            assert certo != any("a origem conta" in x for x in achar({**solta, f"{idioma}.json": {"m": frase}})), f"a tradução que perdeu o plural passou, ou o idioma de uma forma só foi reprovado: {idioma}"
        pega({"pt-BR.json": {"m": {"one": "Uma moeda", "other": "{n} moedas"}}}, "em pt, zero também usa esta forma", "quem tem zero lê 'Uma moeda', e passou")
        assert achar({"pt-BR.json": {"m": {"=0": "Nenhuma", "one": "Uma moeda", "other": "{n} moedas"}}}) == [], "'Uma moeda' com frase própria para zero foi reprovada"
        assert not any("nunca usa" in x for x in achar(com("es", moedas={"one": "{n} a", "many": "{n} de", "other": "{n} b"}))), "reclamou do many de milhão em espanhol"
        pega(com("ar", moedas={"one": "a", "other": "{n}"}), "ar usa também zero, two, few, many", "árabe passou com duas formas")
        pega(com("en", achou="[b]{quem}[/b] {item}"), "marcação", "não viu a marcação a mais")
        pega(com("en"), "AVISO en loja.achou: igual à origem", "não viu o texto sem traduzir")
        textos = {"a": "+50% de dano", "b": "100% de precisão", "c": "20% de chance", "vaga": "[vazio]", "aperte": "Aperte <Enter>", "cor": "[wobble]oi[/wobble]"}
        fora = {"en": ["+50% damage", "100% accuracy", "20% critical chance", "[empty]", "Press <Return>"], "ru": ["+50% урона", "100% точность", "шанс 20%", "[пусто]", "Нажми <Ввод>"], "fr": ["+50 % de dégâts", "100 % de précision", "20 % de chances", "[vide]", "<Entrée>"], "de": ["+50% Schaden", "100%-ige Präzision", "20% Chance", "[leer]", "<Eingabe>"]}
        certos = {"pt-BR.json": textos, **{f"{i}.json": dict(zip(textos, [*fs, "[wobble]hi[/wobble]"])) for i, fs in fora.items()}}
        assert achar(certos) == [], f"porcentagem ou colchete de texto foi lido como variável ou marcação: {achar(certos)}"
        certos["en.json"] = {**certos["en.json"], "cor": "hi"}
        pega(certos, "ERRO en cor: marcação", "não viu a marcação própria do jogo, que abre e fecha")
        pega({"pt-BR.json": pt, "en.json": {**pt, "menu": {"jogar": " "}}}, "ERRO en menu.jogar: está vazia", "não viu o texto vazio")
        pega({"pt-BR.json": pt, "en.json": {**pt, "velha": "Old"}}, "AVISO en velha: sobra", "não viu a chave que sobra")
        pega(com("en", achou="{quem} found {item} "), "AVISO en loja.achou: espaço no começo ou no fim", "não viu o espaço na ponta")
        pega({"pt-BR.json": {"a": "%s achou %s"}}, "AVISO pt-BR a: duas variáveis sem nome", "não viu os dois %s na mesma frase")
        pega({"pt-BR.json": {"a": {"por": "genero", "f": "pronta"}}}, "ERRO pt-BR a: falta a opção 'other'", "não viu a escolha sem saída para o valor que ninguém previu")
        pega({"pt-BR.json": pt, "de.json": {**pt, "menu": {"jogar": "Spielen starten"}}, "notas.json": {"menu.jogar": {"max": 8, "nota": "botão"}}}, "ERRO de menu.jogar: 15 de largura, e o limite é 8", "não viu o texto que passou do limite")
        assert comprimento("ゲームを始める") == 14 and comprimento("[b]{n}[/b] é") == 5, "a largura contou letra em vez de espaço na tela"

        godot = "keys,?plural,_max,pt_BR,ru\nJOGAR,,8,Jogar,Играть\nMOEDAS,MOEDAS,,%d moeda,%d монета\n,,,%d moedas,%d монеты\n"
        pega({"t.csv": godot}, "ERRO ru MOEDAS: plural com 2 forma(s): ru usa 3", "CSV do Godot: não contou as formas")
        assert achar({"t.csv": godot + ",,,,%d монет\n"}) == [], f"CSV do Godot certo foi reprovado: {achar({'t.csv': godot + ',,,,%d монет' + chr(10)})}"
        unity = 'Key,Id,Portuguese (Brazil)(pt-BR),Russian(ru),Russian(ru) Comments\nmoedas,1,"{n:plural:{} moeda|{} moedas}","{n:plural:{} монета|{} монеты}",oi\n'
        pega({"Loja.csv": unity}, "ERRO ru Loja/moedas: plural com 2 forma(s): ru usa 3", "CSV da Unity: não contou as formas da Smart String")
        assert not any("duas vezes" in x for x in achar({"Loja.csv": unity, "Menu.csv": unity})), "a mesma chave em duas tabelas da Unity foi reprovada"
        arabe = "keys,?plural,pt_BR,ar\nMILHAR,,.,\u00a0\nMOEDAS,MOEDAS,{n} moeda,لا عملات\n,,{n} moedas,عملة واحدة\n,,,عملتان\n,,,{n} عملات\n,,,{n} عملة\n,,,%s\n"
        assert achar({"t.csv": arabe % "{n} عملة"}) == [], f"árabe com 'uma moeda' e 'duas moedas' por extenso foi reprovado: {achar({'t.csv': arabe % '{n} عملة'})}"
        pega({"t.csv": arabe % "عملة"}, "ERRO ar MOEDAS other: variável trocada", "não viu o número que falta na sexta forma do árabe")
        par = lambda idioma, texto, origem="{n:plural:{} moeda|{} moedas}": achar({"L.csv": f'Key,Id,Portuguese (Brazil)(pt-BR),X({idioma})\nm,1,"{origem}","{texto}"\n'})
        for idioma, texto in (("ja", "{n}枚"), ("he", "{n:plural:{} matbea|{} matbeot}"), ("en", "{n:plural:no coins|{} coin|{} coins}"), ("fr", "{n:choose(0):Aucune pièce|{n:plural:{} pièce|{} pièces}}")):
            assert par(idioma, texto) == [], f"Smart String certa foi reprovada: {par(idioma, texto)}"
        for idioma, texto, trecho in (("en", "{n} coins", "a origem conta, e esta frase não"), ("fr", "{n:plural:Aucune pièce|{} pièce|{} pièces}", "fr usa 2"), ("ja", "{n:plural:{}枚}", "não conta"), ("hu", "{n:plural:{} a|{} b}", "não conta")):
            assert any(trecho in x for x in par(idioma, texto)), f"a Smart String que a Unity mostraria errada passou: {idioma} {texto}"
        assert list(alternativas("{n:plural:nenhuma|{n} moeda|{n:choose(1|2):a|b} moedas}")) == [3], "Smart String aninhada contada errado"
        po = 'msgid ""\nmsgstr "Language: ru\\n"\n"Plural-Forms: nplurals=3; plural=0;\\n"\n\n#. max: 4\n#, fuzzy\nmsgid "JOGAR"\nmsgstr "Играть"\n\nmsgid "N"\nmsgid_plural "N"\nmsgstr[0] "%d a"\nmsgstr[1] "%d b"\nmsgstr[2] "%d c"\n'
        pega({"pt_BR.po": po.replace("ru", "pt_BR").replace("=3", "=2").replace("Играть", "Ir").replace('\nmsgstr[2] "%d c"', "").replace("#, fuzzy\n", ""), "ru.po": po}, "ERRO ru JOGAR: marcada como fuzzy", "PO: não viu a tradução fuzzy")
        pega({"ru.po": po}, "6 de largura, e o limite é 4", "PO: não leu o limite", origem="ru")
        duas = po.replace("nplurals=3", "nplurals=2").replace('\nmsgstr[2] "%d c"', "")
        pega({"ru.po": duas}, "ERRO ru Plural-Forms: declara 2 forma(s), e ru usa 3", "PO: o cabeçalho copiado de outro idioma passou", origem="ru")

        def recusa(caso, trecho, faz):
            try:
                faz()
            except SystemExit as e:
                assert trecho in str(e), f"{caso}: {e}"
                return
            except Exception as e:
                raise AssertionError(f"{caso}: {type(e).__name__}: {e}")
            raise AssertionError(caso)

        pega({"t.csv": "keys,pt_BR,en\nA,Um,One\nA,Dois,Two\n"}, "ERRO en A: aparece duas vezes", "não viu a chave repetida")
        pega({"pt-BR.json": {"menu": {"one": "Um jogador", "sair": "Sair"}}}, "ERRO pt-BR menu: grupo com nome reservado: one", "não viu o grupo que o módulo da web lê como plural")
        recusa("o JSON com chave repetida passou", "chave repetida no mesmo grupo: a", lambda: achar({"pt-BR.json": '{"a": "x", "a": "y"}'}))
        recusa("número no lugar de texto passou", "a não é texto", lambda: achar({"pt-BR.json": {"a": 3}}))
        recusa("idioma de --fonte escrito errado passou sem conferir", "--fonte jp: não há esse idioma. Há: pt-BR", lambda: achar({"pt-BR.json": pt}, fontes={"jp": []}))
        recusa("a pasta que não existe passou", "não existe", lambda: ler([p / "nada"]))
        recusa("--fonte sem o idioma passou", "escreva IDIOMA=ARQUIVO", lambda: ler_fontes(["pt-BR"]))
        recusa("CSV vazio passou", "está vazio", lambda: achar({"v.csv": ""}))
        recusa("JSON que é uma lista passou", "a raiz precisa ser um grupo", lambda: achar({"pt-BR.json": ["a"]}))
        recusa("nota sem a palavra max passou", "a nota é", lambda: achar({"pt-BR.json": pt, "notas.json": {"menu.jogar": 12}}))
        for nome, conteudo, trecho in (("virgula.json", '{"a": "x",}', "virgula.json: "), ("numero.json", '{"a": 3}', "a não é texto: 3"), ("vazio.po", "", "precisa ser um arquivo com textos")):
            (p / nome).write_text(conteudo, encoding="utf-8")
            recusa(f"pseudo aceitou {nome}", trecho, lambda: gerar_pseudo(p / nome, p / "x", 40, False, "eo"))
        recusa("pseudo aceitou arquivo que não existe", "não existe", lambda: gerar_pseudo(p / "nada.json", p / "x", 40, False, "eo"))
        (p / "ansi.csv").write_bytes("keys,pt_BR\nA,Ação\n".encode("cp1252"))
        recusa("o CSV em ANSI passou", "não está em UTF-8", lambda: ler([p / "ansi.csv"]))
        (p / "f.woff2").write_bytes(b"wOF2" + bytes(64))
        recusa("a fonte WOFF passou", "WOFF precisa ser convertido", lambda: letras_da_fonte(p / "f.woff2"))

        for formato in (4, 12):
            (p / "f.ttf").write_bytes(_fonte_de_teste([(0x20, 0x7E), (0x410, 0x44F)], formato))
            tem = letras_da_fonte(p / "f.ttf")
            assert ord("Я") in tem and ord("я") in tem and ord("ё") not in tem and ord("ç") not in tem and len(tem) == 95 + 64, f"cmap formato {formato} lido errado: {len(tem)} caracteres"
        pega({"pt-BR.json": pt, "ru.json": ru}, "ERRO ru (fonte): 1 caractere(s) sem desenho: ё", "não viu o caractere fora da fonte", fontes={"ru": [p / "f.ttf"]})

        x = pseudo("Olá, {nome}! [b]%d[/b] moedas de ouro", 40)
        assert all(v in x for v in ("{nome}", "%d", "[b]", "[/b]")) and "möédáš" in x, f"a pseudolocalização estragou uma variável: {x}"
        assert pseudo("{dia}/{mes}") == "{dia}/{mes}", "o molde de data ganhou colchetes"
        cresceu = comprimento(x) / comprimento("Olá, {nome}! [b]%d[/b] moedas de ouro")
        assert 1.35 < cresceu < 1.45, f"o texto falso não cresceu 40%: {cresceu:.2f}"
        assert comprimento(pseudo("Jogar")) == 10, f"o botão de uma palavra não dobrou de tamanho: {pseudo('Jogar')}"
        (p / "pt-BR.json").write_text(json.dumps(pt), encoding="utf-8")
        gerar_pseudo(p / "pt-BR.json", p / "qps.json", 40, False, "qps")
        recusa("pseudo gravou em pasta que não existe", "não deu para gravar", lambda: gerar_pseudo(p / "pt-BR.json", p / "nada" / "x.json", 40, False, "qps"))
        falso = json.loads((p / "qps.json").read_text(encoding="utf-8"))
        (p / "notas.json").write_text('{"menu.jogar": {"max": 6}}', encoding="utf-8")
        assert falso["loja"]["moedas"]["one"].startswith("[{n} möédá") and [x for x in conferir(ler([p / "pt-BR.json", p / "qps.json", p / "notas.json"])) if x[0] == "ERRO"] == [], "o arquivo de pseudolocalização não passa na própria conferência"
        (p / "g.csv").write_text(godot, encoding="utf-8")
        gerar_pseudo(p / "g.csv", p / "falso.csv", 40, True, "eo")
        assert ler([p / "falso.csv"]).idiomas["eo"]["MOEDAS"][1].count("%d") == 1, "o plural do CSV perdeu uma forma na pseudolocalização"
    print("ok: chaves, variáveis, plurais, limites, marcação, fontes, CSV, PO, JSON e pseudolocalização conferidos")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--teste", action="store_true", help="autoteste, sem rede")
    sub = ap.add_subparsers(dest="acao")
    c = sub.add_parser("conferir")
    c.add_argument("caminhos", nargs="+")
    c.add_argument("--origem", default="pt-BR")
    c.add_argument("--fonte", action="append", default=[], metavar="IDIOMA=ARQUIVOS", help="fonte principal e reservas, separadas por vírgula")
    s = sub.add_parser("pseudo")
    s.add_argument("origem")
    s.add_argument("--saida", required=True)
    s.add_argument("--mais", type=int, default=40, help="quanto o texto cresce, em %% (padrão 40; até 10 letras, 100)")
    s.add_argument("--rtl", action="store_true", help="vira cada trecho da direita para a esquerda")
    s.add_argument("--idioma", default="eo", help="código da coluna, no CSV do Godot")
    q = sub.add_parser("letras")
    q.add_argument("caminhos", nargs="+")
    q.add_argument("--idioma", required=True)
    q.add_argument("--saida")
    op = ap.parse_args()
    if op.teste:
        return testar()
    if op.acao == "pseudo":
        return gerar_pseudo(op.origem, op.saida, op.mais, op.rtl, op.idioma)
    if op.acao == "letras":
        t = ler(op.caminhos)
        tudo = "".join(sorted(map(chr, letras(x for v in t.idiomas[achar_idioma(t, op.idioma, "--idioma")].values() for _, x in formas(v)) | set(range(0x20, 0x7F)))))
        if op.saida:
            gravar(op.saida, tudo)
        else:
            print(tudo)
        return 0
    if op.acao != "conferir":
        return ap.print_help()
    achados = conferir(ler(op.caminhos), op.origem, ler_fontes(op.fonte))
    for g, idioma, chave, recado in achados:
        print(f"{g:5} {idioma:6} {chave}: {recado}")
    erros = sum(a[0] == "ERRO" for a in achados)
    print(f"{erros} erro(s), {len(achados) - erros} aviso(s)")
    return 1 if erros else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
