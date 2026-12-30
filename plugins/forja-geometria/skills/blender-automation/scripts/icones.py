#!/usr/bin/env python3
# precisa: bpy
"""Renderiza ícones de inventário com fundo transparente, todos com o mesmo ângulo, luz e enquadramento.

  python icones.py assets/*.glb --saida icones/ [--tamanho 256] [--mesma-escala]        com pip install bpy
  blender -b --python-exit-code 1 --python icones.py -- assets/espada.glb --saida icones/
  python icones.py --teste

Lê .blend, .glb, .gltf, .obj e .fbx. Usa o Cycles no processador: sai igual com e sem placa de vídeo, inclusive no CI.
Malha de colisão (-col) não aparece, e o _lod1 de um arquivo que também está na lista é pulado.
Confere cada PNG: vazio ou cortado na borda conta como erro, e o código de saída é 1.
"""
import argparse
import math
import re
import sys
import tempfile
from pathlib import Path

import bpy  # antes de bmesh e mathutils: no pacote do pip, é ele que cria os dois
from mathutils import Euler, Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))  # o Blender não põe a pasta do script no caminho
from exportar_glb import COLISAO, na_tela  # a mesma regra do que vai para o jogo

LOD = re.compile(r"_lod\d+$", re.I)


def argumentos(argv):
    """O que é do script. O Blender passa a linha de comando inteira, e a parte dele acaba em "--"."""
    if "--" in argv:
        return argv[argv.index("--") + 1:]
    return [] if Path(argv[0]).stem.lower().startswith("blender") else argv[1:]


def abrir(arquivo):
    tipo = arquivo.suffix.lower()
    if tipo == ".blend":
        bpy.ops.wm.open_mainfile(filepath=str(arquivo), load_ui=False, use_scripts=False)
        return
    bpy.ops.wm.read_factory_settings(use_empty=True)
    importar = {".glb": "import_scene.gltf", ".gltf": "import_scene.gltf", ".obj": "wm.obj_import", ".fbx": "wm.fbx_import" if "fbx_import" in dir(bpy.ops.wm) else "import_scene.fbx"}.get(tipo)
    if not importar:
        raise RuntimeError(f"formato não lido: {tipo}")
    modulo, nome = importar.split(".")
    getattr(getattr(bpy.ops, modulo), nome)(filepath=str(arquivo))


def projetar(giro):
    """O que aparece no render, visto pela câmera: (centro no mundo, maior lado, profundidade). giro é a rotação da câmera."""
    direita, cima, frente = (giro.to_matrix() @ Vector(e) for e in ((1, 0, 0), (0, 1, 0), (0, 0, 1)))
    eixos = [], [], []
    for o in bpy.data.objects:
        if COLISAO.search(o.name):
            o.hide_render = True  # a caixa de colisão cobriria a espada
    for copia, *_ in na_tela():
        for v in copia.object.data.vertices:
            p = copia.matrix_world @ v.co
            for lista, e in zip(eixos, (direita, cima, frente)):
                lista.append(p.dot(e))
    if not eixos[0]:
        raise RuntimeError("nenhuma malha visível no render")
    meio = [(min(x) + max(x)) / 2 for x in eixos]
    return direita * meio[0] + cima * meio[1] + frente * meio[2], max(max(x) - min(x) for x in eixos[:2]), max(eixos[2]) - min(eixos[2])


def montar_estudio(giro, centro, lado, fundo, margem):
    """Câmera ortográfica e três luzes presas a ela. As luzes do arquivo são desligadas: cada ícone sairia com uma."""
    cena = bpy.context.scene
    for o in cena.objects:
        if o.type == "LIGHT":
            o.hide_render = True
    camera = bpy.data.objects.new("camera_do_icone", bpy.data.cameras.new("camera_do_icone"))
    camera.data.type = "ORTHO"  # sem perspectiva, a espada comprida e o anel têm a mesma leitura
    camera.data.ortho_scale = lado / (1 - 2 * margem)
    distancia = fundo + lado
    camera.data.clip_start, camera.data.clip_end = distancia * 0.01, distancia * 4
    camera.rotation_euler, camera.location = giro, centro + giro.to_matrix() @ Vector((0, 0, distancia))
    cena.collection.objects.link(camera)
    cena.camera = camera
    for nome, graus, forca in (("principal", (-40, -35, 0), 2.6), ("enchimento", (-10, 50, 0), 0.7), ("contorno", (-150, 25, 0), 2.0)):
        luz = bpy.data.objects.new(nome, bpy.data.lights.new(nome, "SUN"))
        luz.data.energy, luz.data.angle = forca, 0.2
        luz.rotation_euler = (giro.to_matrix() @ Euler(map(math.radians, graus)).to_matrix()).to_euler()
        cena.collection.objects.link(luz)
    cena.world = bpy.data.worlds.new("estudio")
    if not cena.world.node_tree:
        cena.world.use_nodes = True  # o 5.x já cria o mundo com nós
    nos = cena.world.node_tree
    onde, eixo, faixa = (nos.nodes.new(f"ShaderNode{t}") for t in ("TexCoord", "SeparateXYZ", "MapRange"))
    faixa.inputs["From Min"].default_value, faixa.inputs["To Min"].default_value, faixa.inputs["To Max"].default_value = -1, 0.05, 1.1
    nos.links.new(onde.outputs["Generated"], eixo.inputs[0])
    nos.links.new(eixo.outputs["Z"], faixa.inputs["Value"])  # claro em cima, escuro embaixo: sem ter o que refletir, metal sai preto
    nos.links.new(faixa.outputs[0], next(n for n in nos.nodes if n.type == "BACKGROUND").inputs["Color"])


def ajustar_render(tamanho, amostras):
    cena, r = bpy.context.scene, bpy.context.scene.render
    r.engine = "CYCLES"  # não pede placa de vídeo nem tela
    cena.cycles.device, cena.cycles.samples, cena.cycles.seed = "CPU", amostras, 0
    r.resolution_x = r.resolution_y = tamanho
    r.resolution_percentage = 100
    r.use_border = False  # região de render do artista: o ícone sairia pela metade
    r.film_transparent = True  # o fundo só fica transparente com isto e com RGBA no arquivo
    r.image_settings.file_format, r.image_settings.color_mode = "PNG", "RGBA"
    r.use_compositing = r.use_sequencer = False  # o .blend do artista pode ter pós-processamento ligado
    cena.view_settings.view_transform = "Standard"  # o padrão do Blender (AgX) desbota: o vermelho da textura sairia rosado
    cena.view_settings.look, cena.view_settings.exposure, cena.view_settings.gamma = "None", 0, 1


def conferir(png):
    """Lê o PNG de volta. Devolve (o que está errado ou None, fração coberta)."""
    im = bpy.data.images.load(str(png))
    n = im.size[0]
    alfa = im.pixels[:][3::4]
    bpy.data.images.remove(im)
    cheios = sum(a > 0.05 for a in alfa) / len(alfa)
    borda = max(max(alfa[:n]), max(alfa[-n:]), max(alfa[::n]), max(alfa[n - 1::n]))
    return "ícone vazio" if cheios < 0.005 else "o objeto encosta na borda" if borda > 0.05 else None, cheios


def principal(argv):
    p = argparse.ArgumentParser(prog="icones.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivos", nargs="*", type=Path)
    p.add_argument("--saida", type=Path, default=Path("icones"))
    p.add_argument("--tamanho", type=int, default=256, help="lado do PNG, em pixels")
    p.add_argument("--giro", type=float, default=35, help="graus em volta do objeto; 0 vê a frente (-Y do Blender)")
    p.add_argument("--altura", type=float, default=25, help="graus acima do horizonte")
    p.add_argument("--inclinar", type=float, default=0, help="graus de giro no plano da imagem; 45 põe espada e lança na diagonal")
    p.add_argument("--margem", type=float, default=0.06, help="fração vazia de cada lado")
    p.add_argument("--amostras", type=int, default=64)
    p.add_argument("--mesma-escala", action="store_true", help="o anel sai menor que a espada, em vez de todos encherem o quadro")
    p.add_argument("--teste", action="store_true")
    op = p.parse_args(argv)
    if op.teste:
        return testar()
    if not op.arquivos:
        p.error("informe ao menos um arquivo")
    giro = (Euler((math.radians(90 - op.altura), 0, math.radians(op.giro))).to_matrix() @ Matrix.Rotation(math.radians(op.inclinar), 3, "Z")).to_euler()
    maior, falhas, prontos = 0, {}, set()
    arquivos = [a for a in op.arquivos if not (LOD.search(a.stem) and a.with_stem(LOD.sub("", a.stem)) in op.arquivos)]
    for arquivo in arquivos if op.mesma_escala else []:
        try:
            abrir(arquivo)
            maior = max(maior, projetar(giro)[1])
        except Exception:
            pass  # o erro aparece na segunda volta
    for arquivo in arquivos:
        png = (op.saida / f"{arquivo.stem}.png").resolve()
        try:
            if str(png).lower() in prontos:
                raise RuntimeError(f"outro arquivo desta rodada já gerou {png.name}: use outra --saida")
            abrir(arquivo)
            centro, lado, fundo = projetar(giro)
            montar_estudio(giro, centro, maior or lado, fundo, op.margem)
            ajustar_render(op.tamanho, op.amostras)
            bpy.context.scene.render.filepath = str(png)
            if bpy.ops.render.render(write_still=True) != {"FINISHED"}:
                raise RuntimeError("o render foi cancelado")
            errado, cheios = conferir(png)
            if errado:
                raise RuntimeError(errado)
            prontos.add(str(png).lower())
            print(f"OK    {png} ({cheios:.0%} coberto)")
        except Exception as e:  # um arquivo ruim, com o erro que for, não para o lote
            falhas[arquivo] = str(e).strip()
            print(f"ERRO  {arquivo}: {falhas[arquivo]}")
    return 1 if falhas else 0


def testar():
    import contextlib
    import io

    def cena(arquivo, *caixas, luz=False):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for nome, tamanho, onde, cor in caixas:
            malha = bpy.data.meshes.new(nome)
            malha.from_pydata([(x, y, z) for z in (0, 1) for y in (0, 1) for x in (0, 1)], [], [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)])
            ob = bpy.data.objects.new(nome, malha)
            ob.scale, ob.location = tamanho, onde
            m = bpy.data.materials.new(nome)
            if not m.node_tree:
                m.use_nodes = True
            tinta = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
            tinta.inputs["Base Color"].default_value, tinta.inputs["Roughness"].default_value = (*cor, 1), 1
            malha.materials.append(m)
            bpy.context.scene.collection.objects.link(ob)
        if luz:
            o = bpy.data.objects.new("sol", bpy.data.lights.new("sol", "SUN"))
            o.data.energy = 50
            bpy.context.scene.collection.objects.link(o)
        bpy.ops.wm.save_as_mainfile(filepath=str(arquivo))
        return arquivo

    def ver(png):
        im = bpy.data.images.load(str(png))
        n, px = im.size[0], im.pixels[:]
        im.buffers_free()
        cheio = [(i % n, i // n) for i in range(n * n) if px[i * 4 + 3] > 0.5]
        xs, ys = [c[0] for c in cheio], [c[1] for c in cheio]
        meio = (sum(ys) // len(ys)) * n + sum(xs) // len(xs)
        return dict(l=max(xs) - min(xs) + 1, a=max(ys) - min(ys) + 1, x=(min(xs) + max(xs) + 1) / 2 / n, y=(min(ys) + max(ys) + 1) / 2 / n, cor=px[meio * 4:meio * 4 + 3], px=px)

    def rodar(*args):
        with contextlib.redirect_stdout(io.StringIO()) as saida:
            codigo = principal([*map(str, args), "--tamanho", "64", "--amostras", "4"])
        return codigo, " | ".join(x for x in saida.getvalue().split("\n") if x.startswith(("ERRO ", "AVISO ")))  # sem o log do Blender

    assert argumentos(["blender", "-b", "--python", "x.py", "--", "a.blend"]) == ["a.blend"], "argumentos do blender -b lidos errado"
    with tempfile.TemporaryDirectory() as d:
        d = Path(d)
        vermelho = (0.8, 0.02, 0.02)
        baú = cena(d / "bau.blend", ("bau", (2, 1, 1), (30, -7, 5), vermelho))
        anel = cena(d / "anel.blend", ("anel", (0.5, 0.5, 0.5), (0, 0, 0), (0.8, 0.6, 0.1)), luz=True)
        sem_luz = cena(d / "anel2.blend", ("anel", (0.5, 0.5, 0.5), (0, 0, 0), (0.8, 0.6, 0.1)))
        codigo, texto = rodar(baú, anel, sem_luz, "--saida", d / "a")
        assert codigo == 0, f"ícones certos foram reprovados: {texto}"
        a, b, c = [ver(d / "a" / f"{n}.png") for n in ("bau", "anel", "anel2")]
        assert all(abs(max(i["l"], i["a"]) - 64 * 0.88) <= 1.5 and abs(i["x"] - 0.5) < 0.02 and abs(i["y"] - 0.5) < 0.02 for i in (a, b)), f"o objeto longe da origem não encheu o quadro: {a['l']}x{a['a']}, {b['l']}x{b['a']}"
        assert a["px"][3] == 0 and a["px"][-1] == 0, "o fundo não ficou transparente"
        assert a["cor"][0] > 0.5 and max(a["cor"][1:]) < 0.28 * a["cor"][0], f"a cor desbotou: {a['cor']}"
        assert list(b["px"]) == list(c["px"]), "a luz do arquivo mudou o ícone"
        rodar(baú, anel, "--saida", d / "b", "--mesma-escala")
        g, p = ver(d / "b" / "bau.png"), ver(d / "b" / "anel.png")
        assert abs(g["l"] - a["l"]) <= 1 and p["l"] < 0.45 * g["l"], f"com a mesma escala, o anel saiu do tamanho do baú: {p['l']} e {g['l']}"
        vara = cena(d / "vara.blend", ("vara", (0.1, 0.1, 2), (0, 0, 0), vermelho))
        rodar(vara, "--saida", d / "a")
        rodar(vara, "--saida", d / "b", "--inclinar", "45")
        reta, torta = ver(d / "a" / "vara.png"), ver(d / "b" / "vara.png")
        assert reta["l"] < 10 and torta["l"] > 50 and torta["a"] > 50, f"inclinar não pôs a peça na diagonal: {torta['l']}x{torta['a']}"
        espada = cena(d / "espada.blend", ("lamina", (0.1, 0.1, 2), (0, 0, 0), vermelho), ("lamina-col", (2, 2, 2), (-1, -1, 0), vermelho))
        bpy.context.scene.render.use_border, bpy.context.scene.render.border_max_y = True, 0.5
        bpy.ops.wm.save_mainfile()
        (d / "outra").mkdir()
        for copia in ("espada_lod1.blend", "outra/espada.blend"):
            (d / copia).write_bytes(espada.read_bytes())
        codigo, texto = rodar(espada, d / "espada_lod1.blend", "--saida", d / "a")
        lamina = ver(d / "a" / "espada.png")
        assert codigo == 0 and lamina["l"] < 10, f"a caixa de colisão cobriu a espada: {lamina['l']}x{lamina['a']}"
        assert lamina["a"] > 50, f"a região de render do artista cortou o ícone: {lamina['a']} de 64"
        assert not (d / "a" / "espada_lod1.png").exists(), "o LOD ganhou ícone"
        codigo, texto = rodar(espada, d / "outra" / "espada.blend", "--saida", d / "e")
        assert "já gerou espada.png" in texto, f"um ícone apagou o outro: {texto}"
        vazio = cena(d / "vazio.blend")
        codigo, texto = rodar(vazio, baú, "--saida", d / "c")
        assert codigo == 1 and "nenhuma malha" in texto and (d / "c" / "bau.png").exists(), f"arquivo vazio passou, ou parou o lote: {texto}"
        codigo, texto = rodar(baú, "--saida", d / "c", "--margem", "-0.1")
        assert codigo == 1 and "encosta na borda" in texto, f"ícone cortado passou: {texto}"
    print("ok")


if __name__ == "__main__":
    sys.exit(principal(argumentos(sys.argv)))
