---
name: asset-pipeline-3d
description: Leva modelos 3D do Blender, de loja ou de gerador de IA até a engine com escala, eixo, pivô, nomes e peso certos, e traz um script que reprova GLB com defeito. Use quando o modelo entra gigante, deitado, preto, sem textura ou pesado demais, ou quando pedirem "importar modelo", "exportar GLB" ou "modelo gerado por IA".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Asset pipeline 3D

Todo modelo chega com um dos mesmos seis defeitos: escala, eixo, pivô, excesso de triângulos, textura grande e nome genérico. Corrigir à mão a cada vez custa caro. Um portão automático reprova na entrada, antes de o defeito virar bug na fase.

## Quando usar

- Primeiro modelo do projeto: é a hora de definir a regra.
- Modelos vindos de loja, freelancer ou gerador de IA.

**Não é esta skill:** criar a forma (`high-poly-hero`, `sculta`); reduzir bytes (`mesh-quantization`, `texture-compression`); direitos de uso (`asset-licensing`); exportar uma pasta inteira por script, com LOD e relatório (`blender-automation`).

## Peça assim

> Prepare **[personagem.glb]** para o jogo: altura de **[1,8 m]**, Y para cima, pivô entre os pés, até **[20 mil]** triângulos, texturas de até **[1024]**, nomes claros. Rode `scripts/validar_glb.py` antes e depois. Se veio de gerador de IA, faça retopologia e separe os materiais. Mostre o modelo na engine ao lado de uma caixa de 1,8 m.

## O contrato

| Item | Regra |
|---|---|
| Formato | GLB (glTF binário) para entregar; o arquivo de trabalho fica fora do build |
| Unidade | 1 unidade = 1 metro |
| Eixo | Y para cima no glTF; o exportador do Blender converte |
| Pivô | base no chão; porta na dobradiça; roda no centro |
| Transformações | escala 1 e rotação zero aplicadas |
| Nomes | `inimigo_lobo`, nunca `Cube.001` |
| Materiais | o menor número possível; cada um é uma chamada |
| Colisão | malha simples separada, com sufixo combinado (`-col` no Godot) |

## Como fazer

1. **Aplique as transformações** antes de exportar (no Blender, *Ctrl+A → All Transforms*).
2. **Exporte por script,** sempre com as mesmas opções. Para uma pasta inteira, com LOD e relatório, use `blender-automation`. O mínimo, conferido à mão em 30/12/2026 com o Blender 5.3.1, pacote `bpy` (este bloco não foi executado na bancada):

```python
# blender --background arte/lobo.blend --python exportar.py
import bpy
bpy.ops.export_scene.gltf(filepath="assets/lobo.glb", export_format="GLB",
    use_selection=False, export_apply=True, export_tangents=True, export_yup=True)
```

   `export_apply` aplica os modificadores, e não as transformações do passo 1: sem ele, uma caixa com chanfro saiu com 12 triângulos no lugar de 108, e com ele a escala do objeto continuou no nó. `export_yup=False` deixa o modelo deitado. Em outra versão, confira os nomes com `help(bpy.ops.export_scene.gltf)`.

3. **Valide:**

```bash
python3 scripts/validar_glb.py assets/lobo.glb --altura 0.9 --tris 15000 --textura 1024
```

O script confere triângulos, dimensões reais com a hierarquia aplicada, base no chão, UV, normais, tangentes, texturas e nomes. Ele reconhece dois erros clássicos: modelo em centímetros e eixo Z para cima. Em personagem com esqueleto, mede a malha na posição que as juntas dão a ela, como a engine desenha.

4. **Otimize** com `gltf-transform` ou `gltfpack` (veja `mesh-quantization`) **e valide de novo.** O script lê posições quantizadas e conta as cópias instanciadas, que o `optimize` do `gltf-transform` cria sozinho a partir de 5 peças iguais. Testamos com a saída do `gltf-transform` 4.5.1 (`quantize`, `meshopt`, `optimize`) e do `gltfpack` 1.3.0: um boneco de 1,80 m continua com 1,80 m, e 6 caixotes de 12 triângulos continuam valendo 72.

   Em dois casos os números ficam ilegíveis sem o decodificador, e o script avisa que não conferiu as dimensões: personagem com esqueleto comprimido em meshopt ou Draco, e cópias instanciadas comprimidas em meshopt, que é o padrão do `optimize`. Neles, vale a medida do passo 3. Para medir também depois, rode o `optimize` com `--compress quantize`.
5. **Coloque no CI:** o build falha se um asset reprovar.

## Modelos de IA

Costumam vir com 100 mil a 1 milhão de triângulos em uma casca só, luz pintada na textura e detalhe derretido nas mãos e no rosto. Antes de usar: retopologia, separação de partes, UV nova e textura refeita. Para objeto distante, simplificar já resolve. Guarde o prompt e os termos do serviço.

## Verifique

- O validador passa sem ERRO, antes e depois de otimizar, com a mesma altura nos dois. Se depois ele disser "dimensões não conferidas", vale a altura de antes.
- Ao lado de uma caixa de 1,8 m, a escala convence.
- Gire a luz: nenhuma face preta (normal invertida) ou sombra fixa (luz pintada).
- Reimportar o arquivo não desfaz ajustes feitos na engine.

## Armadilhas

- **Escala negativa** por espelhamento: em um objeto comum, o Godot e o three.js compensam, e ele aparece certo. Em cópia instanciada (`MultiMesh`, `InstancedMesh`) não, e a peça sai do avesso. Aplique a escala no Blender, que refaz as faces, ou instancie uma malha já espelhada.
- **Corrigir a escala na engine,** objeto por objeto. Corrija no arquivo.
- **Medir personagem pelo nó da malha.** Em malha com esqueleto, o glTF manda ignorar a posição e a escala do nó dela; valem as juntas. Um personagem com nó em escala 0,01 pode estar com o tamanho certo.
- **Ajuste manual dentro da cena importada** some na próxima importação. Herde a cena e altere a filha.

## Skills vizinhas

`character-animation` continua com rig. `level-of-detail` cria os níveis. `ci-builds` roda o portão.
