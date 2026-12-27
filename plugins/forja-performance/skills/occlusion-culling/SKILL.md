---
name: occlusion-culling
description: Deixa de desenhar o que está escondido atrás de paredes e prédios, com PVS calculado antes, portais ou oclusores da engine. Use em cidade, interior, labirinto e corredor quando o FPS cai mesmo olhando para uma parede, ou quando pedirem "occlusion culling", "oclusores", "portais" ou "PVS".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: demo, godot
---

# Occlusion culling

O frustum culling remove o que está fora da tela. Em uma rua, quase tudo que sobra está atrás da primeira fileira de prédios: a GPU desenha a cidade inteira para mostrar vinte fachadas. Na demo, 222 chamadas viraram 25 com a mesma imagem.

## Quando usar

- Cidade, casa, masmorra, corredor, cânion: ambientes com muito bloqueio.
- As chamadas continuam altas com a câmera colada em uma parede.

**Não é esta skill:** campo aberto, deserto, mar, visão de cima. Ali quase nada esconde nada, e o teste vira custo puro.

## Peça assim

> A fase **[rua]** desenha **[222]** objetos com a câmera no chão, e a maioria está atrás de prédios. Calcule a visibilidade por célula de **[10 m]** do caminho do jogador, renderizando códigos de cor em 4 direções a partir de **[5]** pontos por célula, e salve a lista por célula. Em jogo, mostre só os objetos da célula atual. Limite: nenhum objeto visível pode sumir. Mostre a diferença de imagem.

## Como fazer

1. **Escolha o método pelo cenário:**

| Método | Quando | Custo em jogo |
|---|---|---|
| Oclusores da engine | Godot, Unity ou Unreal, cenário comum | baixo, na CPU ou GPU |
| PVS pré-calculado | cenário fixo, câmera no chão, web | quase zero |
| Portais e salas | interior com portas | quase zero |
| Consulta de oclusão na GPU | cenário que muda | um quadro de atraso |

2. **Divida o espaço em células** por onde a câmera passa.
3. **Amostre vários pontos por célula**, inclusive as quinas. Um ponto só esquece o que aparece ao dar um passo para o lado.
4. **Una as listas das células vizinhas** à atual. Resolve a transição sem piscar.
5. **Mantenha sombras em mente:** o prédio escondido ainda pode projetar sombra visível.

## Código

### Three.js: PVS por cor-código (testado na demo)

O three.js não traz occlusion culling. A função `calcularPVS`, completa em [demo/demo.js](demo/demo.js), pinta cada objeto com o próprio número em RGB e lê a imagem:

```js
// id = índice + 1, para que 0 seja o fundo
uniforms: { c: { value: new THREE.Vector3((id & 255) / 255, ((id >> 8) & 255) / 255, ((id >> 16) & 255) / 255) } }
// alvo de render em 8 bits, sem antialias: misturar cores criaria ids falsos
renderer.readRenderTargetPixels(alvo, 0, 0, px, px, buf);
const id = buf[i] | (buf[i + 1] << 8) | (buf[i + 2] << 16);

// em jogo
objetos.forEach((o, i) => { o.visible = pvs[celulaAtual].has(i); });
```

Calcule no build da fase e guarde a lista. Rodar isso em jogo trava, porque `readRenderTargetPixels` espera a GPU.

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
# Project Settings: rendering/occlusion_culling/use_occlusion_culling = true
var oclusor := OccluderInstance3D.new()
var caixa := BoxOccluder3D.new()
caixa.size = Vector3(7, 12, 7)   # um pouco menor que o prédio
oclusor.occluder = caixa
predio.add_child(oclusor)
```

O editor também gera oclusores a partir das malhas (*Bake Occluders* no `OccluderInstance3D`). O teste roda na CPU; muitos oclusores pequenos custam mais do que economizam.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** marque *Occluder Static* e *Occludee Static* e use *Window → Rendering → Occlusion Culling → Bake*. No Unity 6, o *GPU occlusion culling* do GPU Resident Drawer dispensa o bake.
- **Unreal:** já faz por hardware. Para celular, veja *Precomputed Visibility Volume*.

## Verifique

- Percorra o caminho do jogador gravando a imagem com e sem a técnica. A diferença deve ser quase zero em todos os quadros (0,06% dos pixels na demo).
- Pare em cada esquina e gire 360°. É onde a amostragem falha.
- Compare o total: as chamadas caíram mais do que custou o teste?

Demo: `node bancada/visual.mjs occlusion-culling`.

## Armadilhas

- **Objeto aparece do nada ao virar a esquina:** poucos pontos por célula, ou faltou unir as vizinhas.
- **Oclusor maior que a malha** esconde o que deveria ser visto. Faça-o menor.
- **Vidro e grade não são oclusores.**
- **Porta que abre:** trate como portal, com a lista mudando com o estado.

## Skills vizinhas

`frustum-culling` vem antes. `draw-call-batching` reduz o que sobrou; não funda em uma malha só prédios que seriam escondidos separadamente.
