#!/usr/bin/env python3
"""Confere se um arquivo GLB está pronto para entrar no jogo. Só biblioteca padrão.

Uso:
  python3 validar_glb.py modelo.glb [mais.glb ...] [--tris 30000] [--altura 1.8] [--textura 2048] [--mb 10]
  python3 validar_glb.py --teste

Sai com código 1 se houver ERRO. AVISO não reprova.
"""
import argparse
import contextlib
import io
import json
import struct
import sys
import tempfile
from pathlib import Path


def abrir(caminho):
    d = Path(caminho).read_bytes()
    if d[:4] != b"glTF":
        raise ValueError("não é um GLB (cabeçalho glTF ausente)")
    versao, total = struct.unpack("<II", d[4:12])
    if versao != 2 or total != len(d):
        raise ValueError("versão diferente de 2 ou arquivo truncado")
    n, tipo = struct.unpack("<I4s", d[12:20])
    if tipo != b"JSON":
        raise ValueError("primeiro bloco não é JSON")
    doc = json.loads(d[20:20 + n])
    binario = d[20 + n + 8:] if len(d) > 20 + n else b""
    return doc, binario, len(d)


def tamanho_imagem(b):
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", b[16:24])
    if b[:2] == b"\xff\xd8":
        i = 2
        while i + 9 < len(b):
            if b[i] != 0xFF:
                i += 1
                continue
            m = b[i + 1]
            if 0xC0 <= m <= 0xCF and m not in (0xC4, 0xC8, 0xCC):
                h, w = struct.unpack(">HH", b[i + 5:i + 9])
                return w, h
            i += 2 + struct.unpack(">H", b[i + 2:i + 4])[0]
    return None


def mult(a, b):
    return [sum(a[k * 4 + l] * b[c * 4 + k] for k in range(4)) for c in range(4) for l in range(4)]


IDENTIDADE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]


def aplicar(m, v):
    return [m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2] + m[12 + k] for k in range(3)]


def matriz(no):
    if "matrix" in no:
        return no["matrix"]
    x, y, z, w = no.get("rotation", [0, 0, 0, 1])
    sx, sy, sz = no.get("scale", [1, 1, 1])
    t = no.get("translation", [0, 0, 0])
    return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
            2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
            2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, *t, 1]


# componentType do glTF: letra do struct e valor inteiro que representa 1,0 quando o acessor é normalizado
TIPOS = {5120: ("b", 127), 5121: ("B", 255), 5122: ("h", 32767), 5123: ("H", 65535), 5125: ("I", 4294967295), 5126: ("f", 1)}
COMPONENTES = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def decodificar(acessor, valores):
    """min e max de um acessor normalizado vêm em inteiros crus: -32767 a 32767 significa -1 a 1."""
    if not acessor.get("normalized"):
        return valores
    maximo = TIPOS[acessor["componentType"]][1]
    return [max(v / maximo, -1) for v in valores]


def ler_acessor(doc, binario, i):
    """Todos os valores de um acessor, ou None quando estão comprimidos (meshopt, Draco) ou esparsos."""
    a = doc["accessors"][i]
    if "bufferView" not in a or "sparse" in a or "extensions" in doc["bufferViews"][a["bufferView"]]:
        return None
    bv = doc["bufferViews"][a["bufferView"]]
    formato = f"<{COMPONENTES[a['type']]}{TIPOS[a['componentType']][0]}"
    passo, ini = bv.get("byteStride", struct.calcsize(formato)), bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    return [decodificar(a, struct.unpack_from(formato, binario, ini + k * passo)) for k in range(a["count"])]


def pontos_com_esqueleto(doc, binario, atributos, pele, mundo):
    """Vértices na pose do arquivo. Com esqueleto, quem posiciona a malha são as juntas: o glTF manda ignorar o nó dela."""
    lidos = [ler_acessor(doc, binario, atributos[n]) if n in atributos else None for n in ("POSITION", "JOINTS_0", "WEIGHTS_0")]
    inversas = ler_acessor(doc, binario, pele["inverseBindMatrices"]) if "inverseBindMatrices" in pele else [IDENTIDADE] * len(pele["joints"])
    if None in lidos or inversas is None:
        return None
    juntas = [mult(mundo.get(j, IDENTIDADE), inv) for j, inv in zip(pele["joints"], inversas)]
    pontos = []
    for v, js, ps in zip(*lidos):
        soma = sum(ps) or 1
        pontos.append([sum(p / soma * aplicar(juntas[j], v)[k] for j, p in zip(js, ps) if p) for k in range(3)])
    return pontos


def copias_do_no(doc, binario, no):
    """Quantas vezes o nó é desenhado e a matriz de cada cópia (None se os dados estão comprimidos).

    O EXT_mesh_gpu_instancing guarda as cópias em acessores. O optimize do gltf-transform o liga sozinho a partir de 5 peças iguais.
    """
    atributos = no.get("extensions", {}).get("EXT_mesh_gpu_instancing", {}).get("attributes")
    if not atributos:
        return 1, [IDENTIDADE]
    n = doc["accessors"][next(iter(atributos.values()))]["count"]
    lidos = {c: ler_acessor(doc, binario, atributos[c.upper()]) for c in ("translation", "rotation", "scale") if c.upper() in atributos}
    if None in lidos.values():
        return n, None
    return n, [matriz({c: valores[i] for c, valores in lidos.items()}) for i in range(n)]


def analisar(caminho, tris=30000, altura=None, textura=2048, mb=10):
    doc, binario, bytes_ = abrir(caminho)
    erros, avisos = [], []
    acc, malhas, nos = doc.get("accessors", []), doc.get("meshes", []), doc.get("nodes", [])
    total = primitivas = 0
    mn, mx, mundo, sem_medida = [1e30] * 3, [-1e30] * 3, {}, []

    def visitar(i, pai):
        mundo[i] = mult(pai, matriz(nos[i]))
        for f in nos[i].get("children", []):
            visitar(f, mundo[i])

    for i in doc.get("scenes", [{"nodes": []}])[doc.get("scene", 0)].get("nodes", []):
        visitar(i, IDENTIDADE)
    for i, m in mundo.items():
        no = nos[i]
        copias, matrizes = copias_do_no(doc, binario, no)
        for p in malhas[no["mesh"]]["primitives"] if "mesh" in no else []:
            primitivas += 1
            a, onde = p["attributes"], no.get("name") or malhas[no["mesh"]].get("name") or f"nó {i}"
            pos = acc[a["POSITION"]]
            if p.get("mode", 4) == 4:
                total += copias * ((acc[p["indices"]]["count"] if "indices" in p else pos["count"]) // 3)
            if "NORMAL" not in a:
                avisos.append(f"{onde}: sem normais, a engine vai sombrear em facetas")
            mat = doc.get("materials", [{}])[p["material"]] if "material" in p else {}
            if "normalTexture" in mat and "TANGENT" not in a:
                avisos.append(f"{onde}: tem normal map e não tem tangentes")
            if mat and "TEXCOORD_0" not in a and "baseColorTexture" in mat.get("pbrMetallicRoughness", {}):
                erros.append(f"{onde}: tem textura e não tem UV")
            pontos = []
            if "skin" in no:
                pontos = pontos_com_esqueleto(doc, binario, a, doc["skins"][no["skin"]], mundo)
            elif matrizes is None:
                pontos = None
            elif "min" in pos and "max" in pos:
                lo, hi = decodificar(pos, pos["min"]), decodificar(pos, pos["max"])
                cantos = [[(hi if c >> k & 1 else lo)[k] for k in range(3)] for c in range(8)]
                pontos = [aplicar(mult(m, copia), c) for copia in matrizes for c in cantos]
            if pontos is None:
                sem_medida.append(onde)
                continue
            for w in pontos:
                for k in range(3):
                    mn[k], mx[k] = min(mn[k], w[k]), max(mx[k], w[k])
    if not primitivas:
        erros.append("nenhuma malha na cena")
        return dict(erros=erros, avisos=avisos, tris=0, tamanho=[0, 0, 0], primitivas=0, mb=bytes_ / 1048576)
    if sem_medida:
        avisos.append(f"dimensões não conferidas em {', '.join(dict.fromkeys(sem_medida))}: esqueleto ou cópias instanciadas com dados comprimidos. Valide o arquivo antes de comprimir")
    medido = not sem_medida and mn[0] <= mx[0]
    dim = [b - a for a, b in zip(mn, mx)] if medido else None
    if total > tris:
        erros.append(f"{total} triângulos, limite {tris}")
    if bytes_ > mb * 1048576:
        erros.append(f"{bytes_ / 1048576:.1f} MB, limite {mb} MB")
    if altura and medido and not 0.8 <= dim[1] / altura <= 1.25:
        dica = " (parece Z para cima)" if 0.8 <= dim[2] / altura <= 1.25 else " (parece estar em centímetros)" if 60 < dim[1] / altura < 160 else ""
        erros.append(f"altura de {dim[1]:.2f} m, esperado {altura} m{dica}")
    if medido and abs(mn[1]) > 0.05 * max(dim):
        avisos.append(f"a base está em y={mn[1]:.2f}; pivô no chão facilita posicionar")
    if primitivas > 20:
        avisos.append(f"{primitivas} primitivas, uma chamada de desenho cada; junte materiais")
    for im in doc.get("images", []):
        if "bufferView" in im:
            bv = doc["bufferViews"][im["bufferView"]]
            ini = bv.get("byteOffset", 0)
            t = tamanho_imagem(binario[ini:ini + bv["byteLength"]])
            if t and max(t) > textura:
                erros.append(f"imagem {im.get('name', '?')} com {t[0]}x{t[1]}, limite {textura}")
            if t and any(x & (x - 1) for x in t):
                avisos.append(f"imagem {im.get('name', '?')} com {t[0]}x{t[1]}, que não é potência de 2")
    ruins = [n.get("name", "") for n in nos if n.get("name", "").split(".")[0].lower() in ("cube", "object", "mesh", "node", "")]
    if ruins:
        avisos.append(f"{len(ruins)} nó(s) com nome genérico")
    return dict(erros=erros, avisos=avisos, tris=total, tamanho=dim, primitivas=primitivas, mb=bytes_ / 1048576)


def escrever_glb(caminho, doc, blocos, extra):
    """Junta os blocos no binário, um bufferView por bloco (bytes, byteStride ou None)."""
    corpo, doc["bufferViews"] = b"", []
    for dados, passo in blocos:
        doc["bufferViews"].append({"buffer": 0, "byteOffset": len(corpo), "byteLength": len(dados), **({"byteStride": passo} if passo else {}), **extra})
        corpo += dados + b"\0" * (-len(dados) % 4)
    doc["buffers"] = [{"byteLength": len(corpo)}]
    j = json.dumps(doc).encode()
    j += b" " * (-len(j) % 4)
    tudo = struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", len(corpo), b"BIN\0") + corpo
    Path(caminho).write_bytes(b"glTF" + struct.pack("<II", 2, 12 + len(tudo)) + tudo)


def criar_glb(caminho, escala=1.0, nome="Caixote", eixo_z=False, quantizado=None, pele=False, peito=1.0, comprimido=False, copias=0, mexer=None):
    """Caixa mínima de 1 x 2 x 0,5 m com a base no chão, para o autoteste.

    quantizado é a letra do struct (b, B, h ou H) e imita o gltf-transform: posição inteira e normalizada, com a medida real no transform do nó.
    copias imita o EXT_mesh_gpu_instancing: caixas a cada 2 m em x, giradas 90 graus em y, com a medida real no transform de cada cópia.
    pele imita o Mixamo: juntas em centímetros sob um nó com escala 0,01. A metade de cima segue a junta "peito".
    mexer(doc, blocos) recebe o arquivo quase pronto, para o teste pôr nele um defeito.
    """
    a, b = [-0.5, 0.0, -0.25], [0.5, 2.0, 0.25]
    if eixo_z:
        a, b = [-0.5, -0.25, 0.0], [0.5, 0.25, 2.0]
    cantos = [[(b if c >> k & 1 else a)[k] for k in range(3)] for c in range(8)]
    ind = struct.pack("<36H", 0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5)
    caixa = {"mesh": 0, "name": nome, "scale": [escala] * 3}
    pos = {"bufferView": 0, "componentType": 5126, "count": 8, "type": "VEC3", "min": a, "max": b}
    blocos = [(b"".join(struct.pack("<3f", *c) for c in cantos), None), (ind, None)]
    # Volta do espaço quantizado (-1 a 1) para metros: centro e metade do tamanho
    centro, meio = [(x + y) / 2 for x, y in zip(a, b)], [(y - x) / 2 for x, y in zip(a, b)]
    if quantizado:
        if quantizado.isupper():  # sem sinal, vai de 0 a 1, e não de -1 a 1
            centro, meio = a, [y - x for x, y in zip(a, b)]
        # O limite sai do número de bits, e não de TIPOS: usar a mesma tabela para escrever e ler esconderia um erro nela
        limite = 2 ** (8 * struct.calcsize(quantizado) - quantizado.islower()) - 1
        q = [[round((v - c) / m * limite) for v, c, m in zip(p, centro, meio)] for p in cantos]
        blocos[0] = (b"".join(struct.pack(f"<4{quantizado}", *p, 0) for p in q), struct.calcsize(f"4{quantizado}"))
        pos |= {"componentType": {"b": 5120, "B": 5121, "h": 5122, "H": 5123}[quantizado], "normalized": True,
                "min": [min(v) for v in zip(*q)], "max": [max(v) for v in zip(*q)]}
        if not copias:
            caixa |= {"translation": centro, "scale": [m * escala for m in meio]}
    doc = {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [caixa],
           "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "NORMAL": 0}, "indices": 1}]}],
           "accessors": [pos, {"bufferView": 1, "componentType": 5123, "count": 36, "type": "SCALAR"}]}
    if copias:
        base, medida = (centro, meio) if quantizado else ([0, 0, 0], [1, 1, 1])
        base = [base[2], base[1], -base[0]]  # o centro também gira 90 graus em y
        blocos += [(b"".join(struct.pack("<3f", base[0] + 2 * i, *base[1:]) for i in range(copias)), None),
                   (struct.pack("<4h", 0, 23170, 0, 23170) * copias, None), (struct.pack("<3f", *medida) * copias, None)]
        doc["accessors"] += [{"bufferView": 2, "componentType": 5126, "count": copias, "type": "VEC3"},
                             {"bufferView": 3, "componentType": 5122, "normalized": True, "count": copias, "type": "VEC4"},
                             {"bufferView": 4, "componentType": 5126, "count": copias, "type": "VEC3"}]
        caixa["extensions"] = {"EXT_mesh_gpu_instancing": {"attributes": {"TRANSLATION": 2, "ROTATION": 3, "SCALE": 4}}}
    if pele:
        inversas = b""
        for y in (0.5, 1.0):  # leva da malha para a junta, já desfazendo a escala 0,01
            volta = [meio[0], 0, 0, 0, 0, meio[1], 0, 0, 0, 0, meio[2], 0, *centro, 1] if quantizado else IDENTIDADE
            inversas += struct.pack("<16f", *mult([100, 0, 0, 0, 0, 100, 0, 0, 0, 0, 100, 0, 0, -100 * y, 0, 1], volta))
        blocos += [(b"".join(struct.pack("<4B", c[1] > 1, 0, 0, 0) for c in cantos), None), (struct.pack("<4B", 255, 0, 0, 0) * 8, None), (inversas, None)]
        doc["accessors"] += [{"bufferView": 2, "componentType": 5121, "count": 8, "type": "VEC4"},
                             {"bufferView": 3, "componentType": 5121, "normalized": True, "count": 8, "type": "VEC4"},
                             {"bufferView": 4, "componentType": 5126, "count": 2, "type": "MAT4"}]
        doc["meshes"][0]["primitives"][0]["attributes"] |= {"JOINTS_0": 2, "WEIGHTS_0": 3}
        doc["skins"] = [{"joints": [2, 3], "inverseBindMatrices": 4}]
        doc["nodes"] = [{"name": "Armature", "scale": [0.01] * 3, "children": [1, 2]}, {"mesh": 0, "skin": 0, "name": nome},
                        {"name": "quadril", "translation": [0, 50, 0], "children": [3]}, {"name": "peito", "translation": [0, 100 * peito - 50, 0]}]
    if mexer:
        mexer(doc, blocos)
    # O meshopt marca cada bufferView: sem o decodificador, os números deixam de ser legíveis
    escrever_glb(caminho, doc, blocos, {"extensions": {"EXT_meshopt_compression": {}}} if comprimido else {})


def com_textura(lado, *atributos):
    """Põe na caixa um material com cor e normal map de lado x lado pixels e, nos vértices, os atributos pedidos."""
    def mexer(doc, blocos):
        blocos.append((b"\x89PNG\r\n\x1a\n" + struct.pack(">I4sII", 13, b"IHDR", lado, lado), None))  # o tamanho está no começo do PNG
        doc["images"], doc["textures"] = [{"name": "pele", "bufferView": len(blocos) - 1}], [{"source": 0}]
        doc["materials"] = [{"pbrMetallicRoughness": {"baseColorTexture": {"index": 0}}, "normalTexture": {"index": 0}}]
        primitiva = doc["meshes"][0]["primitives"][0]
        primitiva["material"] = 0
        primitiva["attributes"] |= dict.fromkeys(atributos, 0)
    return mexer


def testar():
    with tempfile.TemporaryDirectory() as d:
        g = Path(d) / "a.glb"
        criar_glb(g)
        r = analisar(g, altura=2.0)
        assert not r["erros"] and not r["avisos"], f"reprovou uma caixa correta: {r}"
        assert r["tris"] == 12 and abs(r["tamanho"][1] - 2) < 1e-6, r
        assert analisar(g, tris=10)["erros"], "deveria reprovar por triângulos"
        criar_glb(g, escala=100)
        assert "centímetros" in str(analisar(g, altura=2.0)["erros"]), "modelo em centímetros passou"
        criar_glb(g, eixo_z=True)
        assert "Z para cima" in str(analisar(g, altura=2.0)["erros"]), "modelo deitado passou"
        criar_glb(g, nome="Cube.001")
        assert "genérico" in str(analisar(g)["avisos"]), "nome genérico ficou sem aviso"
        for q in "bBhH":
            criar_glb(g, quantizado=q)
            r = analisar(g, altura=2.0)
            assert not r["erros"] and abs(r["tamanho"][1] - 2) < 1e-3, f"posição quantizada lida sem converter ({q}): {r}"
        for q in (None, "h"):
            criar_glb(g, copias=6, quantizado=q, escala=0.5)  # a escala do nó vale para a caixa e para a distância entre as cópias
            r = analisar(g, altura=1.0)
            certo = r["tris"] == 72 and all(abs(x - y) < 1e-3 for x, y in zip(r["tamanho"], (5.25, 1, 0.5)))
            assert certo and not r["erros"], f"cópias instanciadas fora da conta: {r}"
        criar_glb(g, copias=6, quantizado="h", comprimido=True)
        r = analisar(g, altura=2.0)
        assert r["tris"] == 72 and r["tamanho"] is None and not r["erros"] and "não conferidas" in r["avisos"][0], f"cópias comprimidas com medida inventada: {r}"
        for q in (None, "h"):
            criar_glb(g, pele=True, quantizado=q)
            r = analisar(g, altura=2.0)
            assert not r["erros"] and not r["avisos"] and abs(r["tamanho"][1] - 2) < 1e-3, f"malha com esqueleto medida pelo nó, e não pelas juntas: {r}"
        criar_glb(g, pele=True, peito=2.0)  # a junta de cima sobe 1 m, e só os vértices dela vão junto
        assert abs(analisar(g)["tamanho"][1] - 3) < 1e-3, "os pesos das juntas não foram usados"
        criar_glb(g, pele=True, comprimido=True)
        r = analisar(g, altura=2.0)
        assert r["tamanho"] is None and not r["erros"] and "não conferidas" in r["avisos"][0], r
        def resultado(mexer, **limites):
            criar_glb(g, mexer=mexer)
            r = analisar(g, **limites)
            return " | ".join(r["erros"]), " | ".join(r["avisos"])
        assert resultado(com_textura(1024, "TEXCOORD_0", "TANGENT")) == ("", ""), "reprovou uma textura correta"
        assert "limite 1024" in resultado(com_textura(2048, "TEXCOORD_0", "TANGENT"), textura=1024)[0], "textura grande demais passou"
        assert "potência de 2" in resultado(com_textura(1000, "TEXCOORD_0", "TANGENT"))[1], "textura de lado quebrado sem aviso"
        assert "não tem UV" in resultado(com_textura(1024, "TANGENT"))[0], "textura sem UV passou"
        assert "tangentes" in resultado(com_textura(1024, "TEXCOORD_0"))[1], "normal map sem tangentes ficou sem aviso"
        assert "sem normais" in resultado(lambda doc, _: doc["meshes"][0]["primitives"][0]["attributes"].pop("NORMAL"))[1], "malha sem normais ficou sem aviso"
        assert "a base está em y=1.00" in resultado(lambda doc, _: doc["nodes"][0].update(translation=[0, 1, 0]))[1], "pivô fora do chão ficou sem aviso"
        assert "21 primitivas" in resultado(lambda doc, _: doc["meshes"][0].update(primitives=doc["meshes"][0]["primitives"] * 21))[1], "excesso de primitivas sem aviso"
        assert "MB" in resultado(None, mb=0.0005)[0], "arquivo pesado demais passou"
        jpeg = b"\xff\xd8\xff\xe0" + struct.pack(">H", 16) + bytes(14) + b"\xff\xc0" + struct.pack(">HBHH", 17, 8, 512, 2048) + bytes(8)
        assert tamanho_imagem(jpeg) == (2048, 512), "tamanho de JPEG lido errado"
        criar_glb(g)
        g.write_bytes(g.read_bytes()[:-4])
        try:
            analisar(g)
        except ValueError:
            pass
        else:
            raise AssertionError("aceitou arquivo truncado")
        # O build só para pelo código de saída. O arquivo ruim vem primeiro: um bom depois dele não pode apagar o erro.
        bom, em_cm = Path(d) / "bom.glb", Path(d) / "cm.glb"
        criar_glb(bom, nome="Cube")  # nome genérico é só aviso
        criar_glb(em_cm, escala=100)
        for arquivos, codigo in (([bom], 0), ([em_cm, bom], 1), ([g, bom], 1)):
            with contextlib.redirect_stdout(io.StringIO()) as saida:
                obtido = main([*map(str, arquivos), "--altura", "2"])
            assert obtido == codigo, f"código de saída errado, e o build não saberia: {obtido} no lugar de {codigo}: {saida.getvalue()}"
    print("ok")


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivos", nargs="*")
    p.add_argument("--tris", type=int, default=30000)
    p.add_argument("--altura", type=float, help="altura esperada em metros")
    p.add_argument("--textura", type=int, default=2048, help="lado máximo em pixels")
    p.add_argument("--mb", type=float, default=10)
    p.add_argument("--teste", action="store_true")
    a = p.parse_args(argv)
    if a.teste:
        return testar()
    if not a.arquivos:
        p.error("informe ao menos um .glb")
    falhou = False
    for arq in a.arquivos:
        try:
            r = analisar(arq, a.tris, a.altura, a.textura, a.mb)
        except (ValueError, KeyError, IndexError) as e:
            print(f"{arq}\n  ERRO  {e}")
            falhou = True
            continue
        tamanho = " x ".join(f"{x:.2f}" for x in r["tamanho"]) + " m" if r["tamanho"] else "dimensões não conferidas"
        print(f"{arq}\n  {r['tris']} triângulos, {r['primitivas']} primitivas, {tamanho}, {r['mb']:.2f} MB")
        for e in r["erros"]:
            print(f"  ERRO  {e}")
        for e in r["avisos"]:
            print(f"  AVISO {e}")
        falhou |= bool(r["erros"])
    return 1 if falhou else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
