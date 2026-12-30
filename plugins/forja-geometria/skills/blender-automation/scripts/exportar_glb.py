#!/usr/bin/env python3
# precisa: bpy
"""Exporta arquivos .blend para GLB prontos para o jogo, sem abrir a janela e sem alterar o original.

  python exportar_glb.py arte/ --saida assets/                       com pip install bpy
  blender -b --python-exit-code 1 --python exportar_glb.py -- arte/ --saida assets/
  python exportar_glb.py --teste

Em cada arquivo: aplica modificadores, rotação e escala, traz peças de coleções e do Geometry Nodes, desvira a malha
do avesso, põe a base no chão e no centro, limpa os nomes e lê o GLB de volta para conferir.
As peças saem soltas, sem pai nem Empty. Com esqueleto, animação, shape key ou --hierarquia, só aplica os modificadores:
nomes, pais, pivôs e escala ficam como no arquivo, porque aplicar escala ali quebraria o rig.
Sai com código 1 se algum arquivo falhar; os outros são exportados mesmo assim.
"""
import argparse
import json
import re
import struct
import sys
import tempfile
import unicodedata
from pathlib import Path

import bpy  # antes de bmesh e mathutils: no pacote do pip, é ele que cria os dois
import bmesh
from mathutils import Matrix, Vector

FORMAS = {"MESH", "CURVE", "SURFACE", "FONT", "META"}
GENERICO = re.compile(r"(cube|cubo|plane|plano|sphere|esfera|icosphere|cylinder|cilindro|cone|torus|circle|mesh|object|objeto|node|curve)([._]\d+)?$", re.I)
COLISAO = re.compile(r"-(conv)?col(only)?([._]\d+)?$", re.I)  # sufixo do Godot, que também ignora o número da cópia: fica separada, sem LOD


# trecho: argumentos
def argumentos(argv):
    """O que é do script. O Blender passa a linha de comando inteira, e a parte dele acaba em "--"."""
    if "--" in argv:
        return argv[argv.index("--") + 1:]
    return [] if Path(argv[0]).stem.lower().startswith("blender") else argv[1:]
# fim: argumentos


def limpar(nome, reserva):
    """Tira acento e espaço, e troca o .001 do Blender por _001. Mantém hífen e sublinhado, porque -col e _LOD0 dizem algo para a engine."""
    if GENERICO.match(nome):
        nome = reserva
    nome = unicodedata.normalize("NFKD", nome).encode("ascii", "ignore").decode()
    return re.sub(r"[^A-Za-z0-9_-]+", "_", nome).strip("_") or reserva


def se_mexe(ob, vistos=()):
    """Se a peça tem animação, dela ou de quem ela segue. Câmera de turntable não conta: nenhuma peça a segue."""
    if not ob or ob in vistos:
        return False
    a = ob.animation_data
    if ob.type == "ARMATURE" or (a and (a.action or a.nla_tracks)) or (ob.type == "MESH" and ob.data.shape_keys):
        return True
    return any(se_mexe(x, (*vistos, ob)) for x in (ob.parent, ob.find_armature(), *(getattr(c, "target", None) for c in ob.constraints)))


def tem_normal_map(material):
    return bool(material and material.node_tree and any(n.type == "NORMAL_MAP" for n in material.node_tree.nodes))


def triangular():
    """O exportador só calcula tangente em triângulo e quadrado: com um ngon na malha, ele desiste e avisa em uma linha do log."""
    for ob in bpy.data.objects:
        if ob.type == "MESH" and not ob.library and any(tem_normal_map(v.material) for v in ob.material_slots):
            ob.modifiers.new("triangular", "TRIANGULATE").keep_custom_normals = True


# trecho: aplicar
def aplicar(malha, matriz):
    """Aplica rotação e escala nos vértices, sem deixar a malha do avesso nem torcer normal personalizada."""
    cantos = lambda: [(p.index, malha.loops[i].vertex_index, i) for p in malha.polygons for i in p.loop_indices]
    normais = {(p, v): malha.corner_normals[i].vector.copy() for p, v, i in cantos()} if malha.has_custom_normals else None
    if matriz.determinant() == 0:
        raise RuntimeError("escala zero em um eixo")
    malha.transform(matriz)
    if matriz.determinant() < 0:
        malha.flip_normals()  # escala negativa inverte a ordem dos vértices de cada face
    if normais:  # transform() e flip_normals() não mexem nelas: refaça com a inversa transposta
        certa = matriz.to_3x3().inverted().transposed()
        malha.normals_split_custom_set([(certa @ normais[p, v]).normalized() for p, v, _ in sorted(cantos(), key=lambda c: c[2])])
# fim: aplicar


# trecho: assar
def a_mostra(colecao):
    """O que o render mostra, descendo só pelas coleções ligadas: é na coleção que se costuma esconder molde e booleano."""
    return set() if colecao.hide_render else {o for o in colecao.objects if not o.hide_render}.union(*map(a_mostra, colecao.children))


def na_tela():
    """As cópias com malha que o jogo deve ver. dono é quem está na cena: a própria peça, ou o objeto que a espalha."""
    mostra = a_mostra(bpy.context.scene.collection)
    grafo = bpy.context.evaluated_depsgraph_get()  # aqui os modificadores existem; em ob.data, não
    for copia in grafo.object_instances:  # traz também coleções instanciadas e Geometry Nodes, que não estão em bpy.data.objects
        ob, original = copia.object, copia.object.original
        dono = copia.parent.original if copia.is_instance else original
        # O Geometry Nodes mostra até a pedra que está escondida; a coleção instanciada, não
        oculta = dono.instance_type == "COLLECTION" and (original.hide_render or all(c.hide_render for c in original.users_collection))
        # Texto e curva aparecem duas vezes: como são e já em malha. Só a segunda interessa
        if ob.type == "MESH" and ob.data.polygons and copia.show_self and dono in mostra and not oculta:
            yield copia, original, dono


def assar(reserva):
    """Devolve [(nome, malha, ponto de origem)] de tudo que aparece, já como o jogo vai ver. Uma malha própria por peça."""
    metros = bpy.context.scene.unit_settings.scale_length  # o exportador ignora: uma cena em centímetros sairia 100 vezes maior
    pecas = []
    for copia, original, _ in na_tela():
        ob = copia.object
        malha = ob.data.copy()
        for i, vaga in enumerate(ob.material_slots):  # o material pode estar no objeto, e não na malha
            if i < len(malha.materials):
                malha.materials[i] = vaga.material.original if vaga.material else None
        mundo = copia.matrix_world.copy()
        giro_e_escala = Matrix.Scale(metros, 4) @ Matrix.Translation(-mundo.translation) @ mundo
        aplicar(malha, giro_e_escala)  # depois dos modificadores: antes, o chanfro de 2 cm viraria outro
        pecas.append((limpar(original.name, f"{reserva}_{len(pecas) + 1}"), malha, mundo.translation * metros))
    return pecas
# fim: assar


def desvirar(malha):
    """Malha fechada com volume negativo está do avesso. Devolve True se virou. Em malha aberta, não dá para saber."""
    bm = bmesh.new()
    bm.from_mesh(malha)
    do_avesso = all(a.is_manifold for a in bm.edges) and bm.calc_volume(signed=True) < 0
    bm.free()
    if do_avesso:
        malha.flip_normals()
    return do_avesso


def triangulos(malha):
    malha.calc_loop_triangles()
    return len(malha.loop_triangles)


# trecho: lod
def simplificar(malha, fracao):
    """Cópia da malha com a fração pedida de triângulos. O modificador é lido pelo depsgraph, sem bpy.ops."""
    ob = bpy.data.objects.new("lod", malha.copy())
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new("lod", "DECIMATE")
    m.ratio, m.use_collapse_triangulate = fracao, True
    grafo = bpy.context.evaluated_depsgraph_get()
    nova = ob.evaluated_get(grafo).data.copy()
    bpy.data.objects.remove(ob)
    return nova
# fim: lod


def por_na_cena(pecas, juntar=None):
    """Esvazia a cena e monta só o que vai para o arquivo. juntar é o nome da malha única. O .blend não é salvo, então nada se perde."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    vistos, objetos = {}, []
    for nome, malha, origem in pecas:
        vistos[nome] = vistos.get(nome, 0) + 1
        ob = bpy.data.objects.new(nome if vistos[nome] == 1 else f"{nome}_{vistos[nome]}", malha)
        ob.location = origem
        bpy.context.scene.collection.objects.link(ob)
        objetos.append(ob)
    soltas = [o for o in objetos if not COLISAO.search(o.name)]
    if juntar and len(soltas) > 1:
        for o in soltas:
            o.data.transform(Matrix.Translation(o.location))
            o.location = (0, 0, 0)
        # bpy.ops lê seleção e objeto ativo do contexto. Sem janela, diga quais são; sem isto, ele falha ou junta a coisa errada
        with bpy.context.temp_override(active_object=soltas[0], object=soltas[0], selected_objects=soltas, selected_editable_objects=soltas):
            conferir(bpy.ops.object.join())
        soltas[0].name = juntar


def conferir(resultado):
    if resultado != {"FINISHED"}:
        raise RuntimeError(f"o operador devolveu {resultado}")  # CANCELLED não levanta exceção sozinho


def exportar(caminho, animado=False, aplicar=False):
    caminho.parent.mkdir(parents=True, exist_ok=True)
    conferir(bpy.ops.export_scene.gltf(filepath=str(caminho), export_format="GLB", export_yup=True, export_apply=aplicar, use_renderable=True,
                                       export_tangents=any(map(tem_normal_map, bpy.data.materials)), export_animations=animado, export_cameras=False, export_lights=False))


def ler_glb(caminho):
    """Lê o arquivo de volta, sem bpy: triângulos, caixa em metros com y para cima, nós e primitivas."""
    d = Path(caminho).read_bytes()
    n = struct.unpack("<I", d[12:16])[0]
    doc = json.loads(d[20:20 + n])
    acc, tris, prims, lo, hi, tortos = doc.get("accessors", []), 0, 0, [1e30] * 3, [-1e30] * 3, 0
    for no in doc.get("nodes", []):
        tortos += "rotation" in no or "scale" in no or "matrix" in no
        for p in doc["meshes"][no["mesh"]]["primitives"] if "mesh" in no else []:
            pos, t = acc[p["attributes"]["POSITION"]], no.get("translation", [0, 0, 0])
            tris += acc[p["indices"]]["count"] // 3
            prims += 1
            lo, hi = [min(a, b + c) for a, b, c in zip(lo, pos["min"], t)], [max(a, b + c) for a, b, c in zip(hi, pos["max"], t)]
    return dict(tris=tris, primitivas=prims, tortos=tortos, base=lo[1], tamanho=[b - a for a, b in zip(lo, hi)] if tris else None, nos=[no.get("name", "") for no in doc.get("nodes", [])], bytes=len(d))


def so_exportar(destino, visiveis):
    """Para o que tem rig ou hierarquia: aplica os modificadores e não mexe no resto."""
    malhas = [o for o in visiveis if o.type == "MESH"]
    com_chave = any(o.data.shape_keys for o in malhas)  # com os modificadores aplicados, o exportador joga as shape keys fora
    presos = [f"{o.name} ({m.name})" for o in malhas for m in o.modifiers if com_chave and m.show_viewport and m.type != "ARMATURE"]
    if presos:
        raise RuntimeError(f"no arquivo com shape key os modificadores não vão, e estes sumiriam: {', '.join(presos)}. Aplique no .blend antes de criar as shape keys, ou desligue")
    if not com_chave:
        triangular()
    na_cena = sum(triangulos(c.object.data) for c, *_ in na_tela())
    for c in bpy.data.collections:
        c.hide_render = False  # esconder o esqueleto, ou a coleção dele, tiraria o skin do GLB
    for o in bpy.data.objects:
        o.hide_render = o.type in FORMAS and o not in visiveis
    exportar(destino, True, not com_chave)
    r = ler_glb(destino)
    if r["tris"] != na_cena:
        raise RuntimeError(f"o GLB tem {r['tris']} triângulos, e a cena, {na_cena}. Cópia do Geometry Nodes só vai neste modo com Realize Instances")
    return r | dict(tamanho=None)


def processar(arquivo, saida, op):
    """Exporta um .blend. Devolve a lista de relatórios, um por GLB."""
    bpy.ops.wm.open_mainfile(filepath=str(arquivo), load_ui=False, use_scripts=False)  # use_scripts=False: um .blend pode trazer código que roda ao abrir
    avisos = [f"arquivo ligado não encontrado: {b.filepath}" for b in bpy.data.libraries if not Path(bpy.path.abspath(b.filepath)).exists()]
    nome_do_arquivo = limpar(arquivo.stem, arquivo.stem)
    destino = saida / f"{nome_do_arquivo}.glb"
    niveis = [destino.with_stem(f"{destino.stem}_lod{i}") for i in range(1, len(op.lod) + 1)]
    repetidos = {str(d).lower() for d in [destino, *niveis]} & op.escritos
    if repetidos:
        raise RuntimeError(f"outro arquivo desta rodada já gerou {', '.join(sorted(repetidos))}: mude o nome, ou passe a pasta no lugar dos arquivos")
    op.escritos |= {str(d).lower() for d in [destino, *niveis]}
    cena, visiveis = bpy.context.scene, {o for _, *par in na_tela() for o in par}  # cada peça e quem a espalha
    if not visiveis:
        raise RuntimeError("nenhuma malha visível no render")
    ocultos = [o.name for o in cena.objects if o.type in FORMAS and o not in visiveis and not (o in a_mostra(cena.collection) and o.visible_get())]
    if ocultos:
        avisos.append(f"escondido, não foi: {', '.join(ocultos)}")
    if op.hierarquia or any(map(se_mexe, visiveis)):
        porque = "--hierarquia" if op.hierarquia else "tem esqueleto, animação ou shape key"
        return [so_exportar(destino, visiveis) | dict(arquivo=str(destino), avisos=avisos + [f"{porque}: modificadores aplicados; escala, base e nomes como no arquivo, sem LOD"])]
    presas = [o.name for o in visiveis if o.parent] + [o.name for o in cena.objects if o.type == "EMPTY" and o not in visiveis]
    if presas:
        avisos.append(f"as peças saem soltas, sem pai nem Empty ({', '.join(sorted(presas))}): se o jogo gira ou encaixa algo nelas, use --hierarquia")
    triangular()
    pecas = assar(nome_do_arquivo)
    avisos += [f"{nome}: estava do avesso, virei" for nome, malha, _ in pecas if desvirar(malha)]
    pontos = [malha.vertices[i].co + origem for _, malha, origem in pecas for i in {i for p in malha.polygons for i in p.vertices}]  # vértice solto não vai para o GLB
    lo, hi = Vector(map(min, zip(*pontos))), Vector(map(max, zip(*pontos)))
    if op.pivo == "base":
        pecas = [(n, m, o - Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))) for n, m, o in pecas]
    na_cena, tamanho = sum(triangulos(m) for _, m, _ in pecas), [hi.x - lo.x, hi.z - lo.z, hi.y - lo.y]  # no glTF, y é para cima
    por_na_cena(pecas, destino.stem if op.juntar else None)
    exportar(destino)
    r = dict(arquivo=str(destino), avisos=avisos, **ler_glb(destino))
    if r["tortos"] or r["tris"] != na_cena or any(abs(a - b) > 1e-3 * max(tamanho) for a, b in zip(r["tamanho"], tamanho)):
        raise RuntimeError(f"o GLB não bate com a cena, que tem {na_cena} triângulos e {tamanho} m: {r}")
    relatorios = [r]
    base = [(o.name, o.data, o.location.copy()) for o in bpy.context.scene.objects if not COLISAO.search(o.name)]
    for nivel, fracao in zip(niveis, op.lod):
        por_na_cena([(n, simplificar(m, fracao) if triangulos(m) > 64 else m, o) for n, m, o in base])
        exportar(nivel)
        r = dict(arquivo=str(nivel), avisos=[], **ler_glb(nivel))
        if r["tris"] >= sum(triangulos(m) for _, m, _ in base):
            r["avisos"].append("o LOD não tirou nenhum triângulo: a peça já é simples demais para ele")
        relatorios.append(r)
    return relatorios


def testar():
    import contextlib
    import io

    def cubo(nome, lado=1.0, onde=None, cor=None, **ajustes):
        malha = bpy.data.meshes.new(nome)
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=lado)
        bm.to_mesh(malha)
        bm.free()
        ob = bpy.data.objects.new(nome, malha)
        (onde or bpy.context.scene.collection).objects.link(ob)
        if cor:
            malha.materials.append(bpy.data.materials.get(cor) or bpy.data.materials.new(cor))
        for k, v in ajustes.items():
            setattr(ob, k, v)
        return ob

    def chanfrar(ob, largura):
        m = ob.modifiers.new("chanfro", "BEVEL")
        m.width, m.segments = largura, 1

    def cena(arquivo, montar, **unidade):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for k, v in unidade.items():
            setattr(bpy.context.scene.unit_settings, k, v)
        montar()
        arquivo.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(arquivo))
        return arquivo

    def rodar(*args):
        with contextlib.redirect_stdout(io.StringIO()) as saida:
            try:
                codigo = principal([str(a) for a in args])
            except Exception as e:  # o lote parou no meio: quem chamou diz o que esperava
                codigo = repr(e)
        return codigo, " | ".join(x for x in saida.getvalue().split("\n") if x.startswith(("ERRO ", "AVISO ")))  # sem o log do Blender

    def direto(arquivo):
        """O export comum, com os modificadores ligados, para o teste mostrar o que ele deixa passar."""
        bpy.ops.wm.open_mainfile(filepath=str(arquivo), load_ui=False, use_scripts=False)
        bpy.ops.export_scene.gltf(filepath=str(arquivo.with_suffix(".direto.glb")), export_format="GLB", export_apply=True)
        return ler_glb(arquivo.with_suffix(".direto.glb"))

    def malhas(arquivo):
        """As peças do GLB, com os vértices já na posição do nó."""
        d = Path(arquivo).read_bytes()
        n = struct.unpack("<I", d[12:16])[0]
        doc, dados, saida = json.loads(d[20:20 + n]), d[28 + n:], []

        def ler(i):
            a = doc["accessors"][i]
            v, (letra, quantos) = doc["bufferViews"][a["bufferView"]], {5126: ("f", 3), 5123: ("H", 1), 5125: ("I", 1), 5121: ("B", 1)}[a["componentType"]]
            x = struct.unpack_from(f"<{a['count'] * quantos}{letra}", dados, v.get("byteOffset", 0) + a.get("byteOffset", 0))
            return [Vector(x[k:k + 3]) for k in range(0, len(x), 3)] if quantos == 3 else x
        for no in doc["nodes"]:
            for p in doc["meshes"][no["mesh"]]["primitives"]:
                t, ind, atr = Vector(no.get("translation", (0, 0, 0))), ler(p["indices"]), p["attributes"]
                saida.append(argparse.Namespace(nome=no["name"], vertices=[v + t for v in ler(atr["POSITION"])], normais=ler(atr["NORMAL"]), atributos=set(atr), tris=[ind[k:k + 3] for k in range(0, len(ind), 3)]))
        return saida

    def para_fora(peca):
        """Fração das faces que olham para fora do meio da peça, que é convexa."""
        vs = peca.vertices
        meio = sum(vs, Vector()) / len(vs)
        return sum((vs[b] - vs[a]).cross(vs[c] - vs[a]).dot((vs[a] + vs[b] + vs[c]) / 3 - meio) > 0 for a, b, c in peca.tris) / len(peca.tris)

    assert argumentos(["blender", "-b", "--python", "x.py", "--", "a.blend", "--juntar"]) == ["a.blend", "--juntar"], "argumentos do blender -b lidos errado"
    assert argumentos(["/opt/blender-5.3/blender", "-b", "--python", "x.py"]) == [] and argumentos(["x.py", "a.blend"]) == ["a.blend"], "sem o --, o script leria as opções do próprio Blender"

    with tempfile.TemporaryDirectory() as d:
        d = Path(d)

        def caixote():
            chanfrar(cubo("Cube.001", 0.1, scale=(10, 10, 20), rotation_euler=(0, 0, 0.5), location=(5, 3, 4)), 0.01)
            alca = cubo("alça da tampa", 0.2, scale=(-1, 1, 1), location=(5, 3, 5.1), cor="ferro")
            bm = bmesh.new()
            bm.from_mesh(alca.data)
            bm.faces.ensure_lookup_table()
            bmesh.ops.delete(bm, geom=[bm.faces[0]], context="FACES_ONLY")  # aberta: aqui a conta do volume não ajuda
            bm.to_mesh(alca.data)
            bm.free()
            cubo("molde", 9, hide_render=True)
        original = cena(d / "arte" / "caixas" / "caixote.blend", caixote)
        antes = original.read_bytes()

        def solta():
            cubo("moeda", 2, cor="ouro").data.vertices.add(1)
            bpy.data.meshes["moeda"].vertices[8].co = (0, 0, -50)
        moeda = cena(d / "arte" / "moeda.blend", solta, scale_length=0.01)
        (d / "arte" / "quebrado.blend").write_bytes(b"nao sou um blend")
        codigo, texto = rodar(d / "arte", "--saida", d / "sai", "--lod", "0.5", "--json", d / "r.json")
        assert codigo == 1 and "ERRO" in texto and "quebrado.blend" in texto, f"arquivo quebrado saiu com código {codigo}"
        assert original.read_bytes() == antes, "o .blend original foi alterado"
        caixa = d / "sai" / "caixas" / "caixote.glb"
        assert caixa.exists() and (d / "sai" / "moeda.glb").exists(), "um arquivo ruim parou o lote"
        r = ler_glb(caixa)
        assert sorted(r["nos"]) == ["alca_da_tampa", "caixote_1"], f"nomes ou objeto escondido: {r['nos']}"
        assert r["tortos"] == 0 and abs(r["base"]) < 1e-5 and abs(r["tamanho"][1] - 2.2) < 1e-4, f"escala, eixo ou base errados: {r}"
        pecas = malhas(caixa)
        corpo = next(p for p in pecas if p.nome == "caixote_1")
        alturas = sorted({round(v.y, 3) for v in corpo.vertices})
        assert len(corpo.tris) == 44 and alturas == [0.0, 0.2, 1.8, 2.0], f"o chanfro mudou com a escala, ou o modificador sumiu: {alturas}"
        assert all(para_fora(p) == 1 for p in pecas), "a escala negativa deixou a peça do avesso"
        assert abs(ler_glb(d / "sai" / "moeda.glb")["tamanho"][0] - 0.02) < 1e-6, "a cena em centímetros saiu em metros"
        assert "moeda.blend" not in texto and abs(ler_glb(d / "sai" / "moeda.glb")["base"]) < 1e-6, f"um vértice solto tirou a base do chão: {texto}"
        assert [Path(x["arquivo"]).name for x in json.loads((d / "r.json").read_text())] == ["caixote.glb", "caixote_lod1.glb", "moeda.glb", "moeda_lod1.glb", "quebrado.blend"], "relatório incompleto"

        r = direto(original)
        assert "molde" in r["nos"] and r["tortos"] == 2, f"o export comum mudou, e o texto precisa mudar: {r}"
        assert abs(direto(moeda)["tamanho"][0] - 2) < 1e-6, "o export comum passou a ler a unidade da cena, e o texto precisa mudar"

        def cenario():
            pecas = bpy.data.collections.new("pecas")
            cubo("tijolo", 1, pecas, cor="barro")
            for i in range(3):
                e = bpy.data.objects.new(f"copia{i}", None)
                e.instance_type, e.instance_collection, e.location = "COLLECTION", pecas, (i * 2, 0, 0)
                bpy.context.scene.collection.objects.link(e)
            no = bpy.data.node_groups.new("espalhar", "GeometryNodeTree")
            for direcao in ("INPUT", "OUTPUT"):
                no.interface.new_socket("Geometry", in_out=direcao, socket_type="NodeSocketGeometry")
            entra, sai, espalha, pedra = [no.nodes.new(t) for t in ("NodeGroupInput", "NodeGroupOutput", "GeometryNodeInstanceOnPoints", "GeometryNodeMeshCube")]
            no.links.new(entra.outputs[0], espalha.inputs["Points"])
            no.links.new(pedra.outputs["Mesh"], espalha.inputs["Instance"])
            no.links.new(espalha.outputs[0], sai.inputs[0])
            cubo("pedras", 4, location=(0, 20, 0)).modifiers.new("espalhar", "NODES").node_group = no
            virado = cubo("virado", 1, location=(0, -5, 0), cor="ferro")
            virado.data.flip_normals()
            letra = bpy.data.objects.new("placa", bpy.data.curves.new("placa", "FONT"))
            letra.data.body, letra.data.extrude = "A", 0.1
            bpy.context.scene.collection.objects.link(letra)
            cubo("muro-col", 1, location=(0, -8, 0))
        arq = cena(d / "cenario.blend", cenario)
        codigo, texto = rodar(arq, "--saida", d / "sai")
        nos = ler_glb(d / "sai" / "cenario.glb")["nos"]
        assert codigo == 0 and sum(n.startswith("tijolo") for n in nos) == 3 and sum(n.startswith("pedras") for n in nos) == 8 and nos.count("placa") == 1 and len(nos) == 14, f"peça de coleção, Geometry Nodes ou texto sumiu ou veio em dobro: {nos}"
        assert "virado: estava do avesso" in texto and all(para_fora(p) == 1 for p in malhas(d / "sai" / "cenario.glb") if p.nome == "virado"), "malha do avesso passou"
        falta = ler_glb(d / "sai" / "cenario.glb")["tris"] - direto(arq)["tris"]
        assert falta == 8 * 12, f"o export comum passou a levar as cópias do Geometry Nodes, e o texto precisa mudar: faltam {falta} triângulos"
        rodar(arq, "--saida", d / "junto", "--juntar", "--pivo", "manter")
        r = ler_glb(d / "junto" / "cenario.glb")
        assert sorted(r["nos"]) == ["cenario", "muro-col"] and r["primitivas"] <= 5, f"juntar não juntou, ou levou a colisão junto: {r}"

        def bola():
            bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1, location=(0, 0, 3))
            bpy.context.object.name = "bola"
        rodar(cena(d / "bola.blend", bola), "--saida", d / "sai", "--lod", "0.5,0.1")
        a, b, c = [ler_glb(d / "sai" / f"bola{s}.glb") for s in ("", "_lod1", "_lod2")]
        assert a["tris"] == 2208 and abs(b["tris"] / 2208 - 0.5) < 0.02 and abs(c["tris"] / 2208 - 0.1) < 0.02, f"LOD com contagem errada: {b['tris']} e {c['tris']}"
        assert all(abs(x - y) < 0.1 for x, y in zip(a["tamanho"], c["tamanho"])) and abs(c["base"]) < 0.05, "o LOD mudou de tamanho ou de lugar"

        escala = Vector((2, 1, -0.5))

        def pedra():
            ob = cubo("pedra", cor="rocha", scale=escala)
            bm = bmesh.new()
            bm.loops.layers.uv.new("uv")
            bmesh.ops.create_cone(bm, segments=6, radius1=1, radius2=1, depth=2, cap_ends=True, calc_uvs=True)  # as tampas são faces de seis lados
            bm.to_mesh(ob.data)
            bm.free()
            ob.data.normals_split_custom_set([ob.data.vertices[c.vertex_index].co.normalized() for c in ob.data.loops])  # normais de bola, como em folhagem
            if not ob.active_material.node_tree:
                ob.active_material.use_nodes = True  # o 5.x já cria o material com nós
            nos = ob.active_material.node_tree
            mapa, imagem = nos.nodes.new("ShaderNodeNormalMap"), nos.nodes.new("ShaderNodeTexImage")
            imagem.image = bpy.data.images.new("rocha", 8, 8)
            imagem.image.pack()
            nos.links.new(imagem.outputs[0], mapa.inputs["Color"])
            nos.links.new(mapa.outputs[0], next(n for n in nos.nodes if n.type == "BSDF_PRINCIPLED").inputs["Normal"])
        rodar(cena(d / "pedra.blend", pedra), "--saida", d / "sai", "--pivo", "manter")
        p = malhas(d / "sai" / "pedra.glb")[0]
        assert "TANGENT" in p.atributos, "normal map sem tangente: o exportador desiste diante de uma face de mais de quatro lados"
        certas = [Vector([c / e / e for c, e in zip((v.x, -v.z, v.y), escala)]).normalized() for v in p.vertices]
        assert para_fora(p) == 1 and min(Vector((n.x, -n.z, n.y)).dot(c) for n, c in zip(p.normais, certas)) > 0.999, "a normal personalizada não acompanhou a escala"

        def doc(nome):
            b = (d / "sai" / nome).read_bytes()
            return json.loads(b[20:20 + struct.unpack("<I", b[12:16])[0]])

        def exporta(nome, montar, *args):
            codigo, texto = rodar(cena(d / nome, montar), "--saida", d / "sai", *args)
            return codigo, texto, ler_glb(d / "sai" / Path(nome).with_suffix(".glb")) if codigo == 0 else None

        def girar(ob):
            ob.keyframe_insert("rotation_euler", frame=1)
            ob.rotation_euler = (0, 0, 1)
            ob.keyframe_insert("rotation_euler", frame=20)

        def boneco():
            """Meio corpo com Mirror, como se modela personagem, e o esqueleto fora do render."""
            arm = bpy.data.objects.new("esqueleto", bpy.data.armatures.new("esqueleto"))
            arm.scale, arm.hide_render = (0.01, 0.01, 0.01), True
            bpy.context.scene.collection.objects.link(arm)
            bpy.context.view_layer.objects.active = arm
            bpy.ops.object.mode_set(mode="EDIT")
            arm.data.edit_bones.new("quadril").tail = (0, 0, 100)
            bpy.ops.object.mode_set(mode="OBJECT")
            corpo = cubo("corpo", 100, parent=arm)
            for v in corpo.data.vertices:
                v.co.x += 50
            corpo.vertex_groups.new(name="quadril").add(range(8), 1, "REPLACE")
            corpo.modifiers.new("espelho", "MIRROR")
            corpo.modifiers.new("rig", "ARMATURE").object = arm
        codigo, texto, r = exporta("boneco.blend", boneco, "--lod", "0.5")
        assert r and abs(r["tamanho"][0] - 2) < 1e-4 and len(doc("boneco.glb").get("skins", [])) == 1, f"o personagem saiu pela metade, ou sem o esqueleto: {texto} {r}"
        assert "sem LOD" in texto and not (d / "sai" / "boneco_lod1.glb").exists(), f"personagem com LOD, que perderia o esqueleto: {texto}"

        def turntable():
            chanfrar(cubo("bau", scale=(2, 2, 2)), 0.1)
            camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
            bpy.context.scene.collection.objects.link(camera)
            girar(camera)
        codigo, texto, r = exporta("turntable.blend", turntable)
        assert r["tris"] == 44 and abs(r["tamanho"][1] - 2) < 1e-4 and "animação" not in texto, f"a câmera animada mudou o export da peça: {texto} {r}"

        def portas():
            girar(cubo("porta"))
            batente = cubo("batente", location=(3, 0, 0))
            batente.constraints.new("COPY_ROTATION").target = bpy.data.objects["porta"]
        exporta("portas.blend", portas)
        assert len(doc("portas.glb").get("animations", [])) >= 1, "a action não foi para o GLB"

        def na_nla():
            porta = cubo("porta")
            girar(porta)
            porta.animation_data.nla_tracks.new().strips.new("abrir", 1, porta.animation_data.action)
            porta.animation_data.action = None
        exporta("nla.blend", na_nla)
        assert len(doc("nla.glb").get("animations", [])) == 1, "a animação guardada na NLA sumiu"

        def rosto(modificador=None):
            ob = cubo("rosto")
            ob.shape_key_add(name="base")
            ob.shape_key_add(name="sorriso").data[0].co.z = 2
            if modificador:
                ob.modifiers.new("espelho", modificador)
        exporta("rosto.blend", rosto)
        assert "targets" in doc("rosto.glb")["meshes"][0]["primitives"][0], "a shape key não foi para o GLB"
        codigo, texto, _ = exporta("rosto2.blend", lambda: rosto("MIRROR"))
        assert codigo == 1 and "rosto (espelho)" in texto, f"o modificador sumiu calado por causa da shape key: {texto}"

        def torre():
            base = cubo("torre", cor="ferro")
            cano = cubo("cano", 0.2, parent=base, location=(0, 1, 0))
            boca = bpy.data.objects.new("boca_do_cano", None)
            boca.parent = cano
            bpy.context.scene.collection.objects.link(boca)
            cano.data.materials.append(None)
            cano.material_slots[0].link = "OBJECT"
            cano.material_slots[0].material = bpy.data.materials.new("latao")
        codigo, texto, r = exporta("torre.blend", torre)
        assert "(boca_do_cano, cano)" in texto and "--hierarquia" in texto, f"a hierarquia foi desfeita sem aviso: {texto}"
        assert sorted(m["name"] for m in doc("torre.glb").get("materials", [])) == ["ferro", "latao"], "material perdido"
        exporta("torre.blend", torre, "--hierarquia")
        nos = {n["name"]: [doc("torre.glb")["nodes"][i]["name"] for i in n.get("children", [])] for n in doc("torre.glb")["nodes"]}
        assert nos == {"torre": ["cano"], "cano": ["boca_do_cano"], "boca_do_cano": []}, f"--hierarquia não manteve os pais: {nos}"

        def moldes():
            cubo("peca")
            fora, dentro, kit, corte = [bpy.data.collections.new(n) for n in ("moldes", "booleanos", "kit", "corte")]
            bpy.context.scene.collection.children.link(fora)
            fora.children.link(dentro)
            kit.children.link(corte)
            fora.hide_render = corte.hide_render = True
            cubo("molde", 9, dentro)
            cubo("tijolo", 1, kit)
            cubo("cortador", 9, corte)
            copia = bpy.data.objects.new("copia", None)
            copia.instance_type, copia.instance_collection, copia.location = "COLLECTION", kit, (3, 0, 0)
            bpy.context.scene.collection.objects.link(copia)
        codigo, texto, r = exporta("moldes.blend", moldes)
        assert sorted(r["nos"]) == ["peca", "tijolo"] and "escondido, não foi: molde" in texto, f"o molde da coleção escondida foi para o jogo: {r['nos']} {texto}"

        def espalhadas():
            """Pedra escondida e espalhada pelo Geometry Nodes: o render mostra as cópias, e o jogo também precisa delas."""
            pedra, no = cubo("pedra", hide_render=True), bpy.data.node_groups.new("espalhar", "GeometryNodeTree")
            for direcao in ("INPUT", "OUTPUT"):
                no.interface.new_socket("Geometry", in_out=direcao, socket_type="NodeSocketGeometry")
            entra, sai, espalha, info = [no.nodes.new(t) for t in ("NodeGroupInput", "NodeGroupOutput", "GeometryNodeInstanceOnPoints", "GeometryNodeObjectInfo")]
            info.inputs["Object"].default_value, info.inputs["As Instance"].default_value = pedra, True
            no.links.new(entra.outputs[0], espalha.inputs["Points"])
            no.links.new(info.outputs["Geometry"], espalha.inputs["Instance"])
            no.links.new(espalha.outputs[0], sai.inputs[0])
            cubo("chao", 4).modifiers.new("espalhar", "NODES").node_group = no
        codigo, texto, r = exporta("espalhadas.blend", espalhadas)
        assert codigo == 0 and r["tris"] == 8 * 12, f"as cópias da pedra escondida sumiram: {texto} {r}"

        def muros():
            for nome in ("muro", "muro", "muro-col", "muro-col"):
                cubo(nome)
        exporta("muros.blend", muros, "--juntar", "--lod", "0.5")
        assert sorted(ler_glb(d / "sai" / "muros.glb")["nos"]) == ["muro-col", "muro-col_001", "muros"], "a segunda colisão foi fundida na malha visível"
        assert ler_glb(d / "sai" / "muros_lod1.glb")["nos"] == ["muros"], "a segunda colisão ganhou LOD"
        assert "não tirou nenhum triângulo" in rodar(d / "muros.blend", "--saida", d / "sai", "--lod", "0.5")[1], "LOD igual ao original sem aviso"
        with contextlib.redirect_stderr(io.StringIO()) as erro:
            try:
                rodar(d / "muros.blend", "--saida", d / "sai", "--lod", "50,15")
            except SystemExit:
                pass
        assert "entre 0 e 1" in erro.getvalue(), "--lod 50,15 passou como fração"

        def chapado():
            ob = cubo("adesivo", scale=(1, 1, 0))
            ob.data.normals_split_custom_set([(0, 0, 1)] * len(ob.data.loops))
        cena(d / "lote" / "a" / "adesivo.blend", chapado)
        cena(d / "lote" / "b" / "bau.blend", lambda: cubo("bau"))
        cena(d / "lote" / "c" / "Baú.blend", lambda: cubo("bau", 3))
        codigo, texto = rodar(*sorted((d / "lote").rglob("*.blend")), "--saida", d / "lote")
        assert codigo == 1 and "adesivo.blend: escala zero" in texto, f"escala zero passou, ou parou o lote: {texto}"
        assert "Baú.blend: outro arquivo desta rodada já gerou" in texto and ler_glb(d / "lote" / "bau.glb")["tamanho"][0] == 1, f"dois arquivos com o mesmo nome: um apagou o outro: {texto}"
        codigo, texto = rodar(cena(d / "vazio.blend", lambda: cubo("oculto", hide_render=True)), "--saida", d / "sai")
        assert codigo == 1 and "nenhuma malha" in texto, "arquivo sem malha passou calado"
    print("ok")


def fracoes(texto):
    try:
        lista = [float(x) for x in texto.split(",")]
    except ValueError:
        lista = [0]
    if not all(0 < x < 1 for x in lista):
        raise argparse.ArgumentTypeError(f"{texto!r}: use frações entre 0 e 1, como 0.5,0.15 para 50% e 15%")
    return lista


def principal(argv):
    p = argparse.ArgumentParser(prog="exportar_glb.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("entrada", nargs="*", type=Path, help="arquivos .blend ou pastas, lidas com as subpastas")
    p.add_argument("--saida", type=Path, default=Path("."), help="pasta dos GLB; repete as subpastas da entrada")
    p.add_argument("--lod", type=fracoes, default=[], metavar="0.5,0.2", help="gera nome_lod1.glb, nome_lod2.glb com essa fração de triângulos")
    p.add_argument("--juntar", action="store_true", help="uma malha só: uma chamada de desenho por material")
    p.add_argument("--pivo", choices=["base", "manter"], default="base", help="base: conjunto no chão e no centro (padrão)")
    p.add_argument("--hierarquia", action="store_true", help="mantém pais, pivôs e Empties, para torre, veículo e ponto de encaixe: só aplica os modificadores")
    p.add_argument("--json", type=Path, help="grava o relatório")
    p.add_argument("--teste", action="store_true")
    op = p.parse_args(argv)
    if op.teste:
        return testar()
    alvos = [(f, f.parent.relative_to(e)) for e in op.entrada if e.is_dir() for f in sorted(e.rglob("*.blend"))] + [(e, Path()) for e in op.entrada if not e.is_dir()]
    if not alvos:
        p.error("nenhum .blend na entrada")
    tudo, falhas, op.escritos = [], 0, set()
    for arquivo, sub in alvos:
        try:
            prontos = processar(arquivo, op.saida / sub, op)
        except Exception as e:  # um arquivo ruim, com o erro que for, não para o lote; o código de saída conta
            falhas += 1
            prontos = [dict(arquivo=str(arquivo), erro=str(e).strip())]
        for r in prontos:
            print(f"ERRO  {r['arquivo']}: {r['erro']}" if "erro" in r else f"OK    {r['arquivo']}: {r['tris']} triângulos, {r['primitivas']} primitivas, {' x '.join(f'{x:.2f}' for x in r['tamanho']) + ' m' if r['tamanho'] else 'tamanho não medido'}, {r['bytes'] / 1024:.0f} KB")
            for a in r.get("avisos", []):
                print(f"AVISO {a}")
        tudo += prontos
    if op.json:
        op.json.write_text(json.dumps(tudo, ensure_ascii=False, indent=1), encoding="utf-8")
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.exit(principal(argumentos(sys.argv)))
