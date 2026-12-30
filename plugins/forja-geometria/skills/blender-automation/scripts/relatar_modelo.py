#!/usr/bin/env python3
# precisa: bpy
"""Diz o que há de errado em um modelo antes de ele entrar no jogo. Lê .blend, .glb, .gltf, .obj e .fbx, e não altera nada.

  python relatar_modelo.py arte/*.blend [--tris 20000] [--json relatorio.json]        com pip install bpy
  blender -b --python-exit-code 1 --python relatar_modelo.py -- arte/lobo.blend --tris 20000
  python relatar_modelo.py --teste

Conta triângulos com os modificadores aplicados, e também coleções instanciadas e cópias do Geometry Nodes, como o exportar_glb.py. Sai com código 1 se houver ERRO. AVISO não reprova.
"""
import argparse
import json
import re
import sys
import tempfile
from collections import Counter
from pathlib import Path

import bpy  # antes de bmesh e mathutils: no pacote do pip, é ele que cria os dois
import bmesh

sys.path.insert(0, str(Path(__file__).resolve().parent))  # o Blender não põe a pasta do script no caminho
from exportar_glb import FORMAS, a_mostra, na_tela  # a mesma regra do que vai para o jogo

GENERICO = re.compile(r"(cube|cubo|plane|plano|sphere|esfera|icosphere|cylinder|cilindro|cone|torus|circle|mesh|object|objeto|node|curve)([._]\d+)?$", re.I)


def argumentos(argv):
    """O que é do script. O Blender passa a linha de comando inteira, e a parte dele acaba em "--"."""
    if "--" in argv:
        return argv[argv.index("--") + 1:]
    return [] if Path(argv[0]).stem.lower().startswith("blender") else argv[1:]


def abrir(arquivo):
    """Abre ou importa. Sempre de uma cena vazia: a de fábrica traz cubo, câmera e luz, que entrariam na conta."""
    if arquivo.suffix.lower() == ".blend":
        bpy.ops.wm.open_mainfile(filepath=str(arquivo), load_ui=False, use_scripts=False)
        return
    bpy.ops.wm.read_factory_settings(use_empty=True)
    tipo = arquivo.suffix.lower()
    if tipo in (".glb", ".gltf"):
        r = bpy.ops.import_scene.gltf(filepath=str(arquivo))
    elif tipo == ".obj":
        r = bpy.ops.wm.obj_import(filepath=str(arquivo))
    elif tipo == ".fbx":  # o importador novo veio depois do 4.2; hasattr não serve, porque bpy.ops responde a qualquer nome
        r = (bpy.ops.wm.fbx_import if "fbx_import" in dir(bpy.ops.wm) else bpy.ops.import_scene.fbx)(filepath=str(arquivo))
    else:
        raise RuntimeError(f"formato não lido: {arquivo.suffix}")
    if r != {"FINISHED"}:
        raise RuntimeError("o importador desistiu")


def geometria(malha, soldar=False):
    """Defeitos que só aparecem olhando as ligações entre as faces. Devolve um Counter.
    soldar é para malha vinda de glTF: ele parte o vértice em toda quina viva, e um cubo certo pareceria seis placas soltas."""
    bm = bmesh.new()
    bm.from_mesh(malha)
    if soldar:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    c = Counter()
    for a in bm.edges:
        faces = len(a.link_faces)
        c["arestas abertas"] += faces == 1
        c["arestas com mais de duas faces"] += faces > 2
        c["arestas sem face"] += faces == 0
        c["pares de faces vizinhas com lados opostos"] += faces == 2 and not a.is_contiguous
    c["vértices soltos"] = sum(not v.link_edges for v in bm.verts)
    c["faces sem área"] = sum(f.calc_area() < 1e-10 for f in bm.faces)
    c["vértices repetidos no mesmo lugar"] = len(bmesh.ops.find_doubles(bm, verts=bm.verts, dist=1e-6)["targetmap"])
    fechada = bool(bm.faces) and not (c["arestas abertas"] or c["arestas com mais de duas faces"] or c["arestas sem face"])
    c["malha do avesso"] = fechada and not c["pares de faces vizinhas com lados opostos"] and bm.calc_volume(signed=True) < 0
    bm.free()
    return +c  # o + tira os zeros


GRAVES = {"pares de faces vizinhas com lados opostos", "malha do avesso", "faces sem área"}


def imagens_de(material):
    return [n.image for n in material.node_tree.nodes if n.type == "TEX_IMAGE" and n.image] if material and material.node_tree else []


def relatar(arquivo, limite=None):
    abrir(arquivo)
    erros, avisos, medidas, chamadas, cena = [], [], [], 0, bpy.context.scene
    if abs(cena.unit_settings.scale_length - 1) > 1e-6:
        avisos.append(f"a unidade da cena é {cena.unit_settings.scale_length:g} m, e o exportador de glTF ignora isso")
    for im in bpy.data.images:
        if im.source == "FILE" and not im.packed_file and not Path(bpy.path.abspath(im.filepath, library=im.library)).is_file():
            erros.append(f"textura sem arquivo: {im.name} ({im.filepath})")
    objetos, vistos, medidos = Counter(), set(), set()
    for copia, ob, _ in na_tela():
        malha, onde = copia.object.data, ob.name  # com os modificadores; ob.data não os vê
        chamadas += len({f.material_index for f in malha.polygons})
        malha.calc_loop_triangles()
        objetos[onde] += len(malha.loop_triangles)
        medidas += [copia.matrix_world @ v.co for v in malha.vertices]
        if copia.matrix_world.determinant() == 0 and f"{onde}: escala zero em um eixo" not in erros:
            erros.append(f"{onde}: escala zero em um eixo")
        if malha.as_pointer() not in medidos:  # as cópias dividem a malha: os defeitos dela contam uma vez
            medidos.add(malha.as_pointer())
            for defeito, n in geometria(malha, arquivo.suffix.lower() in ('.glb', '.gltf')).items():
                (erros if defeito in GRAVES else avisos).append(f"{onde}: {defeito}" + ("" if n is True else f": {n}"))
        if ob in vistos:
            continue
        vistos.add(ob)
        escala = ob.matrix_world.to_scale()
        if ob.matrix_world.determinant() < 0:
            avisos.append(f"{onde}: escala negativa; em cópia instanciada, a peça sai do avesso")
        elif max(abs(e - 1) for e in escala) > 1e-3 and not ob.find_armature():
            avisos.append(f"{onde}: escala não aplicada ({', '.join(f'{e:.3g}' for e in escala)})")
        for m in ob.modifiers:
            if m.show_render and not m.show_viewport:
                avisos.append(f"{onde}: o modificador {m.name} só aparece no render, e não vai para o arquivo")
        materiais = [v.material for v in ob.material_slots]
        if None in materiais or not materiais:
            avisos.append(f"{onde}: sem material, ou com vaga vazia")
        if not malha.uv_layers and any(imagens_de(m) for m in materiais):
            erros.append(f"{onde}: tem textura e não tem UV")
        if GENERICO.match(ob.name):
            avisos.append(f"{onde}: nome genérico")
    mostra = a_mostra(cena.collection)
    for ob in cena.objects:
        if ob.type in FORMAS and ob not in vistos and not (ob in mostra and ob.visible_get()):
            avisos.append(f"{ob.name}: está escondido; ficou fora da conta, e o exportador comum leva junto")
    if not objetos:
        erros.append("nenhuma malha na cena")
    total, metros = sum(objetos.values()), cena.unit_settings.scale_length
    tamanho = [(max(p[k] for p in medidas) - min(p[k] for p in medidas)) * metros for k in range(3)] if medidas else [0, 0, 0]
    if limite and total > limite:
        erros.append(f"{total} triângulos, limite {limite}")
    if medidas and not 0.01 <= max(tamanho) <= 100:
        avisos.append(f"o maior lado tem {max(tamanho):.4g} m: confira a unidade")
    return dict(arquivo=str(arquivo), tris=total, tamanho=tamanho, chamadas=chamadas, maiores=[(t, n) for n, t in objetos.most_common(5)], erros=erros, avisos=avisos)


def testar():
    import contextlib
    import io

    def malha(nome, vertices, faces, material=True):
        me = bpy.data.meshes.new(nome)
        me.from_pydata(vertices, [], faces)
        ob = bpy.data.objects.new(nome, me)
        bpy.context.scene.collection.objects.link(ob)
        if material:
            me.materials.append(bpy.data.materials.get("tinta") or bpy.data.materials.new("tinta"))
        return ob

    cantos = [(x, y, z) for z in (0, 1) for y in (0, 1) for x in (0, 1)]
    lados = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]  # caixa de 1 m, faces para fora
    assert argumentos(["blender", "-b", "--python", "x.py", "--", "a.blend"]) == ["a.blend"], "argumentos do blender -b lidos errado"

    with tempfile.TemporaryDirectory() as d:
        d, arq = Path(d), Path(d) / "a.blend"

        def ver(montar, **k):
            bpy.ops.wm.read_factory_settings(use_empty=True)
            montar()
            bpy.ops.wm.save_as_mainfile(filepath=str(arq))
            r = relatar(arq, **k)
            return r, " | ".join(r["erros"]), " | ".join(r["avisos"])

        r, e, a = ver(lambda: malha("caixa", cantos, lados))
        assert (e, a) == ("", "") and r["tris"] == 12 and all(abs(x - 1) < 1e-6 for x in r["tamanho"]), f"reprovou uma caixa correta: {r}"
        assert "malha do avesso" in ver(lambda: malha("caixa", cantos, [f[::-1] for f in lados]))[1], "caixa do avesso passou"
        assert "lados opostos: 4" in ver(lambda: malha("caixa", cantos, [lados[0][::-1]] + lados[1:]))[1], "uma face virada passou"
        assert "arestas abertas: 4" in ver(lambda: malha("caixa", cantos, lados[1:]))[2], "caixa sem fundo ficou sem aviso"
        assert "vértices soltos: 1" in ver(lambda: malha("caixa", cantos + [(9, 9, 9)], lados))[2], "vértice solto ficou sem aviso"
        assert "repetidos no mesmo lugar: 1" in ver(lambda: malha("caixa", cantos + [(0, 0, 0)], lados))[2], "vértice repetido ficou sem aviso"
        assert "faces sem área: 1" in ver(lambda: malha("caixa", cantos + [(2, 0, 0)], lados + [(0, 1, 8)]))[1], "face sem área passou"

        def sujo():
            ob = malha("Cube.001", cantos, lados, material=False)
            ob.scale = (3, 1, 1)
            ob.modifiers.new("dobro", "SUBSURF").levels = 2
            m = ob.modifiers.new("chanfro", "BEVEL")
            m.show_viewport = False
            malha("virado", cantos, lados).scale = (-1, 1, 1)
            malha("oculto", cantos, lados).hide_render = True
            bpy.context.scene.unit_settings.scale_length = 0.001
        r, e, a = ver(sujo)
        assert r["tris"] == 192 + 12 and r["maiores"][0] == (192, "Cube.001"), f"os triângulos não contam o modificador: {r['tris']}"
        faltam = [x for x in ("escala não aplicada (3, 1, 1)", "nome genérico", "sem material", "chanfro só aparece no render", "virado: escala negativa", "oculto: está escondido", "unidade da cena é 0.001", "confira a unidade") if x not in a]
        assert not faltam, f"avisos que faltaram: {faltam}"

        def com_textura():
            ob = malha("caixa", cantos, lados)
            m = ob.active_material
            if not m.node_tree:
                m.use_nodes = True
            m.node_tree.nodes.new("ShaderNodeTexImage").image = bpy.data.images.new("tinta", 4, 4)
            im = bpy.data.images["tinta"]
            im.source, im.filepath = "FILE", "//sumiu.png"
        r, e, a = ver(com_textura)
        assert "textura sem arquivo: tinta (//sumiu.png)" in e and "tem textura e não tem UV" in e, f"textura perdida ou sem UV passou: {e}"

        def duas_cores():
            ob = malha("caixa", cantos, lados)
            ob.data.materials.append(bpy.data.materials.new("aro"))
            ob.data.polygons[0].material_index = 1
        assert ver(duas_cores)[0]["chamadas"] == 2 and "limite 10" in ver(duas_cores, limite=10)[1], "chamadas ou limite de triângulos errados"

        def texto():
            ob = bpy.data.objects.new("placa", bpy.data.curves.new("placa", "FONT"))
            ob.data.body, ob.data.extrude = "L", 0.1
            bpy.context.scene.collection.objects.link(ob)
        assert ver(texto)[0]["tris"] == 20, "texto extrudado não foi contado"

        assert "escala zero em um eixo" in ver(lambda: setattr(malha("adesivo", cantos, lados), "scale", (1, 1, 0)))[1], "escala zero em um eixo passou"

        def cenario():
            """20 cópias de uma caixa por coleção, 8 pelo Geometry Nodes, e um molde na coleção escondida."""
            kit, moldes, raiz = bpy.data.collections.new("kit"), bpy.data.collections.new("moldes"), bpy.context.scene.collection
            raiz.children.link(moldes)
            moldes.hide_render = True
            for ob, onde in ((malha("caixa", cantos, lados), kit), (malha("molde", [(9 * x, y, z) for x, y, z in cantos], lados), moldes)):
                raiz.objects.unlink(ob)
                onde.objects.link(ob)
            for i in range(20):
                e = bpy.data.objects.new(f"copia{i}", None)
                e.instance_type, e.instance_collection, e.location = "COLLECTION", kit, (0, 0, 2 * i)
                raiz.objects.link(e)
            no = bpy.data.node_groups.new("espalhar", "GeometryNodeTree")
            for direcao in ("INPUT", "OUTPUT"):
                no.interface.new_socket("Geometry", in_out=direcao, socket_type="NodeSocketGeometry")
            entra, sai, espalha, pedra = [no.nodes.new(t) for t in ("NodeGroupInput", "NodeGroupOutput", "GeometryNodeInstanceOnPoints", "GeometryNodeMeshCube")]
            no.links.new(entra.outputs[0], espalha.inputs["Points"])
            no.links.new(pedra.outputs["Mesh"], espalha.inputs["Instance"])
            no.links.new(espalha.outputs[0], sai.inputs[0])
            malha("pedras", cantos, lados).modifiers.new("espalhar", "NODES").node_group = no
        r, e, a = ver(cenario, limite=300)
        assert r["tamanho"][0] < 3 and "molde: está escondido" in a, f"o molde da coleção escondida entrou na conta: {r}"
        assert r["tris"] == 28 * 12 and r["chamadas"] == 28 and abs(r["tamanho"][2] - 39.5) < 1e-6 and "336 triângulos, limite 300" in e and r["maiores"][0] == (240, "caixa"), f"as cópias ficaram fora da conta: {r}"

        # Os outros formatos: o mesmo caixote em pé, 1 x 1 x 2 m, precisa voltar com o mesmo tamanho
        ver(lambda: malha("caixa", [(x, y, 2 * z) for x, y, z in cantos], lados))
        bpy.ops.export_scene.gltf(filepath=str(d / "c.glb"), export_format="GLB")
        bpy.ops.wm.obj_export(filepath=str(d / "c.obj"))
        bpy.ops.export_scene.fbx(filepath=str(d / "c.fbx"))
        for f in ("c.glb", "c.obj", "c.fbx"):
            r = relatar(d / f)
            assert not r["erros"] and not r["avisos"] and r["tris"] == 12 and all(abs(x - y) < 1e-3 for x, y in zip(r["tamanho"], (1, 1, 2))), f"{f} voltou diferente: {r}"

        (d / "quebrado.blend").write_bytes(b"nada")
        for alvos, codigo in (([d / "c.glb"], 0), ([d / "quebrado.blend", d / "c.glb"], 1), ([d / "c.glb", "--tris", "5"], 1)):
            with contextlib.redirect_stdout(io.StringIO()) as saida:
                obtido = principal([str(x) for x in alvos])
            assert obtido == codigo, f"código de saída {obtido} no lugar de {codigo}, com {[x.name if isinstance(x, Path) else x for x in alvos]}"
    print("ok")


def principal(argv):
    p = argparse.ArgumentParser(prog="relatar_modelo.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivos", nargs="*", type=Path)
    p.add_argument("--tris", type=int, help="limite de triângulos por arquivo")
    p.add_argument("--json", type=Path, help="grava o relatório")
    p.add_argument("--teste", action="store_true")
    op = p.parse_args(argv)
    if op.teste:
        return testar()
    if not op.arquivos:
        p.error("informe ao menos um arquivo")
    tudo = []
    for arquivo in op.arquivos:
        try:
            r = relatar(arquivo, op.tris)
            print(f"{arquivo}\n  {r['tris']} triângulos, {r['chamadas']} chamadas de desenho, {' x '.join(f'{x:.2f}' for x in r['tamanho'])} m (z para cima)")
            print(f"  maiores: {', '.join(f'{n} {t}' for t, n in r['maiores'])}")
        except Exception as e:  # um arquivo ruim, com o erro que for, não para a lista
            r = dict(arquivo=str(arquivo), erros=[str(e).strip()], avisos=[])
            print(arquivo)
        for x in r["erros"]:
            print(f"  ERRO  {x}")
        for x in r["avisos"]:
            print(f"  AVISO {x}")
        tudo.append(r)
    if op.json:
        op.json.write_text(json.dumps(tudo, ensure_ascii=False, indent=1), encoding="utf-8")
    return 1 if any(r["erros"] for r in tudo) else 0


if __name__ == "__main__":
    sys.exit(principal(argumentos(sys.argv)))
