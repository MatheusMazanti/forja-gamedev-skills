---
name: blender-automation
description: Roda o Blender por script, sem abrir a janela, para exportar uma pasta de .blend com LOD, renderizar ícones com fundo transparente e relatar defeitos de modelo. Use quando o script dá "context is incorrect", o modificador some, ou quando pedirem "Python no Blender", "bpy" ou "exportar em lote".
compatibility: Precisa do Blender 4.2 ou mais novo, ou do pacote bpy do pip. Testado no 4.2.23, 4.5.18, 5.0.1 e 5.3.1.
metadata:
  forja-origem: complementar
  forja-verificacao: script, fonte
---

# Blender automation

Exportar à mão funciona para um modelo. Com trinta, alguém esquece de aplicar a escala, leva o molde escondido ou exporta a cadeira sem o chanfro, e o defeito só aparece no jogo. Um script faz igual todas as vezes, roda no CI e diz qual arquivo está errado. O que ele não faz é julgar se a peça é bonita: para isso, renderize e olhe.

## Quando usar

- Vários `.blend` para exportar, sempre com a mesma regra, ou de novo a cada mudança da arte.
- Ícones de inventário, relatório de triângulos, LOD em lote, conferência de modelo comprado.
- Um script de Blender que funciona na janela e falha no terminal.

**Não é esta skill:** o contrato do arquivo e a otimização depois do Blender (`asset-pipeline-3d`); o agente mexendo no Blender aberto (`engine-mcp`); criar peça técnica por texto, sem Blender (`sculta`); desenhar a forma do objeto principal (`high-poly-hero`).

## Peça assim

> Exporte todos os `.blend` de **[arte/]** para **[assets/]** em GLB, sem abrir o Blender e sem alterar os originais: modificadores, rotação e escala aplicados, base no chão, nomes limpos e LOD de **[50% e 15%]**. Rode antes o relatório de defeitos com limite de **[20 mil]** triângulos. Me mostre os ERROS dos dois e os AVISOS do export, que dizem o que ficou de fora. Depois passe o `validar_glb.py` nos arquivos prontos. Gere ícones de **[256 px]** com fundo transparente. O comando precisa sair com código diferente de zero se algum arquivo falhar.

## Os dois jeitos de rodar

| | Comando | Quando |
|---|---|---|
| Pacote `bpy` | `pip install bpy` e `python script.py arte/` | CI e agente: sem instalar o programa. O pacote exige a versão certa do Python: 3.11 até o 5.0, 3.13 do 5.1 em diante ([PyPI](https://pypi.org/project/bpy/), lido em 30/12/2026) |
| Blender instalado | `blender -b --python-exit-code 1 --python script.py -- arte/` | Máquina do artista, com os add-ons dele |

Os três scripts aceitam as duas formas. Copie os três juntos: `relatar_modelo.py` e `icones.py` usam a regra do que aparece, que está em `exportar_glb.py`. Aqui rodaram com o pacote `bpy`, em quatro versões; a forma `blender -b` não foi executada aqui, e muda só a linha de comando:

- **O que é seu vem depois do `--`.** O Blender entrega a linha inteira em `sys.argv`.
- **`--python-exit-code 1` vem antes de `--python`.** Os argumentos são executados na ordem. Sem ele, um erro no script imprime o traceback e o Blender sai com código 0: o CI fica verde. `sys.exit(1)`, que os três scripts usam, vale mesmo sem ele (código do Blender, [linha de comando](https://github.com/blender/blender/blob/main/source/creator/creator_args.cc) e [saída do Python](https://github.com/blender/blender/blob/main/source/blender/python/generic/py_capi_utils.cc), lido em 30/12/2026).

```python scripts/exportar_glb.py#argumentos
def argumentos(argv):
    """O que é do script. O Blender passa a linha de comando inteira, e a parte dele acaba em "--"."""
    if "--" in argv:
        return argv[argv.index("--") + 1:]
    return [] if Path(argv[0]).stem.lower().startswith("blender") else argv[1:]
```

## Como fazer

1. **Relate antes de exportar.** Triângulos com os modificadores, faces viradas, malha do avesso, textura perdida, escala, unidade e nomes, em `.blend`, `.glb`, `.obj` ou `.fbx`:

   ```bash
   python scripts/relatar_modelo.py arte/*.blend --tris 20000
   ```

2. **Exporte a pasta.** O original não é alterado, e um arquivo ruim não para o lote:

   ```bash
   python scripts/exportar_glb.py arte/ --saida assets/ --lod 0.5,0.15
   ```

   `--juntar` faz uma malha só, com uma chamada por material. `--pivo manter` respeita a posição do arquivo, para porta e roda. Nome terminado em `-col`, a colisão do Godot, fica separado e sem LOD.

   As peças saem soltas, sem pai nem Empty, e o script avisa. Para torre com cano, veículo e ponto de encaixe, use `--hierarquia`: aplica só os modificadores e mantém pais, pivôs e escala. Arquivo com esqueleto, animação ou shape key já sai assim, sem LOD. Shape key e modificador não cabem no mesmo arquivo: o script dá ERRO e diz qual modificador sumiria.
3. **Valide o GLB** com o `validar_glb.py` de `asset-pipeline-3d`, que lê o arquivo sem o Blender.
4. **Faça os ícones** com a mesma câmera e a mesma luz para todos:

   ```bash
   python scripts/icones.py assets/*.glb --saida icones/ --tamanho 256
   ```

   A malha `-col` não aparece, e o `_lod1` ao lado do original é pulado. `--mesma-escala` mantém o anel menor que a espada. `--inclinar 45` põe peça comprida na diagonal. `--giro` e `--altura` mudam o ângulo. Usa o Cycles no processador, sem placa de vídeo.
5. **Escreva o seu script a partir destes.** O padrão que aguenta crescer: abrir, ler tudo do depsgraph, montar malhas novas com `bpy.data`, esvaziar a cena, exportar e ler o arquivo de volta.

## Código (executado em `scripts/`)

`bpy.ops` imita cliques: depende de seleção, objeto ativo e modo, e muda de comportamento conforme o que está na tela. Prefira `bpy.data` e `bmesh`, e deixe `bpy.ops` para abrir, importar, exportar e renderizar.

Ler o que o jogo vai ver, com modificadores, coleções instanciadas e Geometry Nodes:

```python scripts/exportar_glb.py#assar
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
```

Aplicar a transformação sem o `Ctrl+A`:

```python scripts/exportar_glb.py#aplicar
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
```

Usar um modificador como função:

```python scripts/exportar_glb.py#lod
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
```

## O que quebra

Cada linha foi vista rodando, no Blender 4.2 e no 5.3:

| Sintoma | Causa | Correção |
|---|---|---|
| `poll() failed, context is incorrect` | `bpy.ops` sem objeto ativo ou seleção | `bpy.data`, ou `with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob]):` |
| `Cannot apply to a multi user` | duas peças usam a mesma malha | copie a malha: `ob.data = ob.data.copy()` |
| O chanfro sumiu, ou a contagem veio baixa | `ob.data` não tem os modificadores | `ob.evaluated_get(depsgraph)` |
| O chanfro mudou de tamanho | a escala foi aplicada antes do modificador: com escala 10, 1 m virou 0,1 m | aplique o modificador primeiro |
| Posição ou tamanho antigos | `matrix_world` só muda depois de avaliar a cena | `bpy.context.view_layer.update()` |
| Tudo 100 vezes maior | cena em centímetros: o exportador de glTF ignora a unidade | multiplique por `scale_length` |
| Peça do avesso | escala negativa, aplicada com `mesh.transform()` | `mesh.flip_normals()` se o determinante for negativo |
| O molde escondido foi para o jogo | o exportador leva até o que está oculto | `use_renderable=True`, ou exporte só o que você montou, sem esquecer a coleção com o render desligado |
| O personagem saiu pela metade, sem o Mirror | sem `export_apply=True`, nenhum modificador vai para o GLB | ligue; o esqueleto continua. Com ele ligado, a shape key de peça com modificador é que some |
| As pedras do Geometry Nodes sumiram | cópias não viram malha sozinhas | leia `depsgraph.object_instances`, ou use *Realize Instances* |
| Texto e curva em dobro | aparecem no depsgraph como são e já em malha | fique só com `type == "MESH"` |
| Normal map sem tangente | uma face de mais de quatro lados faz o exportador desistir, com um aviso no log | *Triangulate* com `keep_custom_normals` |
| Um cubo a mais em tudo | a cena de fábrica tem cubo, câmera e luz | `read_factory_settings(use_empty=True)` |
| `No module named 'bmesh'` | no pacote do pip, `bpy` precisa ser importado primeiro | não deixe o formatador ordenar os `import` |
| Cores desbotadas no ícone | o padrão de cor é AgX | `view_transform = "Standard"` |

Dois erros que não avisam: um operador pode devolver `{'CANCELLED'}` sem levantar exceção, então confira `== {'FINISHED'}`; e `hasattr(bpy.ops.wm, "qualquer_nome")` é sempre verdadeiro, então pergunte com `in dir(bpy.ops.wm)`.

## O que muda entre versões

Conferido rodando o mesmo script nas quatro:

| | 4.2 | 4.5 | 5.0 | 5.3 |
|---|---|---|---|---|
| Nome do EEVEE em `render.engine` | `BLENDER_EEVEE_NEXT` | `BLENDER_EEVEE_NEXT` | `BLENDER_EEVEE` | `BLENDER_EEVEE` |
| Material e mundo novos já têm nós | não: ligue `use_nodes` | não | sim; `use_nodes` avisa que sai no 6.0 | idem |
| Compositor da cena | `scene.node_tree` | `scene.node_tree` | `compositing_node_group` | idem, com aviso de que sai no 6.0 |
| `action.fcurves` | tem | tem | não tem: use os slots da action | não tem |
| `bpy.ops.wm.fbx_import` | não: `import_scene.fbx` | tem | tem | tem |
| `export_image_add_webp` no glTF | tem | tem | tem | não tem |

Fixe a versão no CI e suba de propósito.

## Verifique

- `find assets -name '*.glb' -exec python3 validar_glb.py --tris 20000 {} +`, com o script de `asset-pipeline-3d`: nenhum ERRO. O `find` entra nas subpastas. `--altura 1.8` só no arquivo do personagem, porque vale para todos da lista.
- Os `.blend` continuam iguais: `git status` limpo na pasta da arte.
- Ponha um arquivo quebrado na pasta: o comando sai com código 1, diz qual é, e os outros são exportados.
- Abra o LOD menor ao lado do original, na distância em que ele aparece: a silhueta é a mesma.
- Ponha os ícones sobre o fundo do inventário: nenhum halo, nenhuma borda cortada.
- `python scripts/exportar_glb.py --teste`, e o mesmo nos outros dois, na sua versão do Blender.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `BPY=/caminho/python node bancada/scripts.mjs blender-automation`.

## Armadilhas

- **Salvar por cima.** Script que aplica modificadores e salva o `.blend` apaga o trabalho editável. Exporte sem salvar.
- **`.blend` de terceiros executa código** ao abrir, se a execução automática estiver ligada. Abra com `use_scripts=False`.
- **Referência velha.** Depois de `open_mainfile`, todo objeto guardado em variável morreu. Guarde nomes e caminhos.
- **Curvar a regra para personagem.** Aplicar escala em malha com esqueleto quebra o rig. Conserte no arquivo, com o artista.
- **EEVEE em máquina sem placa de vídeo.** No nosso teste, com a máquina ocupada, a cena de fábrica em 128 px levou 4 minutos; no Cycles, 0,4 s.
- **Draco e meshopt não vêm no pacote do pip** (visto no 5.3.1): o log mostra `Draco is not available`, e o export segue sem compressão. Comprima depois, com `gltf-transform` (`mesh-quantization`).
- **Licença.** O Blender é GPL, e o pacote `bpy` também ([PyPI](https://pypi.org/project/bpy/), lido em 30/12/2026). Pelo que se conhece da posição da Blender Foundation (não conferimos a página oficial), o modelo e a imagem que você exporta são seus, em qualquer licença, e um script que importa `bpy`, se for distribuído, precisa de licença compatível com a GPL. Usar dentro do estúdio não é distribuir. Na dúvida, consulte alguém da área jurídica.

## Skills vizinhas

`asset-pipeline-3d` valida e otimiza o que sai daqui. `level-of-detail` diz a que distância trocar. `trim-sheets` e `pbr-textures` cuidam do material. `ci-builds` roda os comandos a cada mudança. `asset-licensing` registra a origem de modelo comprado.
