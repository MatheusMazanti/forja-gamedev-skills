#!/usr/bin/env python3
"""Confere se um arquivo GLB está pronto para entrar no jogo. Só biblioteca padrão.

Uso:
  python3 validar_glb.py modelo.glb [mais.glb ...] [--tris 30000] [--altura 1.8] [--textura 2048] [--mb 10]
  python3 validar_glb.py --teste

Sai com código 1 se houver ERRO. AVISO não reprova.
"""
import argparse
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


def matriz(no):
    if "matrix" in no:
        return no["matrix"]
    x, y, z, w = no.get("rotation", [0, 0, 0, 1])
    sx, sy, sz = no.get("scale", [1, 1, 1])
    t = no.get("translation", [0, 0, 0])
    return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
            2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
            2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, *t, 1]


def analisar(caminho, tris=30000, altura=None, textura=2048, mb=10):
    doc, binario, bytes_ = abrir(caminho)
    erros, avisos = [], []
    acc, malhas, nos = doc.get("accessors", []), doc.get("meshes", []), doc.get("nodes", [])
    total = primitivas = 0
    mn, mx = [1e30] * 3, [-1e30] * 3
    ident = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

    def visitar(i, pai):
        nonlocal total, primitivas
        no, m = nos[i], mult(pai, matriz(nos[i]))
        if "mesh" in no:
            for p in malhas[no["mesh"]]["primitives"]:
                primitivas += 1
                a = p["attributes"]
                pos = acc[a["POSITION"]]
                if p.get("mode", 4) == 4:
                    total += (acc[p["indices"]]["count"] if "indices" in p else pos["count"]) // 3
                if "NORMAL" not in a:
                    avisos.append(f"{no.get('name', i)}: sem normais, a engine vai sombrear em facetas")
                mat = doc.get("materials", [{}])[p["material"]] if "material" in p else {}
                if "normalTexture" in mat and "TANGENT" not in a:
                    avisos.append(f"{no.get('name', i)}: tem normal map e não tem tangentes")
                if mat and "TEXCOORD_0" not in a and "baseColorTexture" in mat.get("pbrMetallicRoughness", {}):
                    erros.append(f"{no.get('name', i)}: tem textura e não tem UV")
                lo, hi = pos.get("min"), pos.get("max")
                if lo and hi:
                    for c in range(8):
                        v = [(hi if c >> k & 1 else lo)[k] for k in range(3)]
                        for k in range(3):
                            w = m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2] + m[12 + k]
                            mn[k], mx[k] = min(mn[k], w), max(mx[k], w)
        for f in no.get("children", []):
            visitar(f, m)

    for i in doc.get("scenes", [{"nodes": []}])[doc.get("scene", 0)].get("nodes", []):
        visitar(i, ident)
    if not primitivas:
        erros.append("nenhuma malha na cena")
        return dict(erros=erros, avisos=avisos, tris=0, tamanho=[0, 0, 0], primitivas=0, mb=bytes_ / 1048576)
    dim = [b - a for a, b in zip(mn, mx)]
    if total > tris:
        erros.append(f"{total} triângulos, limite {tris}")
    if bytes_ > mb * 1048576:
        erros.append(f"{bytes_ / 1048576:.1f} MB, limite {mb} MB")
    if altura and not 0.8 <= dim[1] / altura <= 1.25:
        dica = " (parece Z para cima)" if 0.8 <= dim[2] / altura <= 1.25 else " (parece estar em centímetros)" if 60 < dim[1] / altura < 160 else ""
        erros.append(f"altura de {dim[1]:.2f} m, esperado {altura} m{dica}")
    if abs(mn[1]) > 0.05 * max(dim):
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


def criar_glb(caminho, escala=1.0, nome="Caixote", eixo_z=False):
    """Caixa mínima de 1 x 2 x 0,5 m com a base no chão, para o autoteste."""
    a, b = [-0.5, 0.0, -0.25], [0.5, 2.0, 0.25]
    if eixo_z:
        a, b = [-0.5, -0.25, 0.0], [0.5, 0.25, 2.0]
    v = b"".join(struct.pack("<3f", *[(b if c >> k & 1 else a)[k] for k in range(3)]) for c in range(8))
    ind = struct.pack("<36H", 0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5)
    doc = {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0, "name": nome, "scale": [escala] * 3}],
           "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "NORMAL": 0}, "indices": 1}]}],
           "accessors": [{"bufferView": 0, "componentType": 5126, "count": 8, "type": "VEC3", "min": a, "max": b}, {"bufferView": 1, "componentType": 5123, "count": 36, "type": "SCALAR"}],
           "bufferViews": [{"buffer": 0, "byteLength": 96}, {"buffer": 0, "byteOffset": 96, "byteLength": 72}], "buffers": [{"byteLength": 168}]}
    j = json.dumps(doc).encode()
    j += b" " * (-len(j) % 4)
    corpo = struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", 168, b"BIN\0") + v + ind
    Path(caminho).write_bytes(b"glTF" + struct.pack("<II", 2, 12 + len(corpo)) + corpo)


def testar():
    with tempfile.TemporaryDirectory() as d:
        g = Path(d) / "a.glb"
        criar_glb(g)
        r = analisar(g, altura=2.0)
        assert not r["erros"] and not r["avisos"], r
        assert r["tris"] == 12 and abs(r["tamanho"][1] - 2) < 1e-6, r
        assert analisar(g, tris=10)["erros"], "deveria reprovar por triângulos"
        criar_glb(g, escala=100)
        assert "centímetros" in analisar(g, altura=2.0)["erros"][0]
        criar_glb(g, eixo_z=True)
        assert "Z para cima" in analisar(g, altura=2.0)["erros"][0]
        criar_glb(g, nome="Cube.001")
        assert "genérico" in analisar(g)["avisos"][0]
        g.write_bytes(g.read_bytes()[:-4])
        try:
            analisar(g)
            raise AssertionError("aceitou arquivo truncado")
        except ValueError:
            pass
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivos", nargs="*")
    p.add_argument("--tris", type=int, default=30000)
    p.add_argument("--altura", type=float, help="altura esperada em metros")
    p.add_argument("--textura", type=int, default=2048, help="lado máximo em pixels")
    p.add_argument("--mb", type=float, default=10)
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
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
        print(f"{arq}\n  {r['tris']} triângulos, {r['primitivas']} primitivas, {' x '.join(f'{x:.2f}' for x in r['tamanho'])} m, {r['mb']:.2f} MB")
        for e in r["erros"]:
            print(f"  ERRO  {e}")
        for e in r["avisos"]:
            print(f"  AVISO {e}")
        falhou |= bool(r["erros"])
    return 1 if falhou else 0


if __name__ == "__main__":
    sys.exit(main())
