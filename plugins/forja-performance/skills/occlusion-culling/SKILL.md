---
name: occlusion-culling
description: Deixa de desenhar o que está escondido atrás de paredes e prédios, com PVS calculado antes, portais ou oclusores da engine. Use em cidade, interior, labirinto e corredor quando o FPS cai mesmo olhando para uma parede, ou quando pedirem "occlusion culling", "oclusores", "portais" ou "PVS".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: demo, godot
---

# Occlusion culling

O frustum culling remove o que está fora da tela. Em uma rua, quase tudo que sobra está atrás da primeira fileira de prédios: a GPU desenha a cidade inteira para mostrar vinte fachadas. Na demo, 222 chamadas viraram 43 com a mesma imagem.

## Quando usar

- Cidade, casa, masmorra, corredor, cânion: ambientes com muito bloqueio.
- As chamadas continuam altas com a câmera colada em uma parede.

**Não é esta skill:** campo aberto, deserto, mar, visão de cima. Ali quase nada esconde nada, e o teste vira custo puro.

## Peça assim

> A fase **[rua]** desenha **[222]** objetos com a câmera no chão, e a maioria está atrás de prédios. Calcule a visibilidade por célula de **[10 m]** do caminho do jogador, renderizando códigos de cor em 4 direções a partir de **[5]** pontos por célula, e salve a lista por célula. Em jogo, mostre só os objetos da célula atual e das vizinhas. Limite: nenhum objeto visível pode sumir. Percorra **[50 m]** girando a câmera e mostre a pior diferença de imagem.

## Como fazer

1. **Escolha o método pelo cenário:**

| Método | Quando | Custo em jogo |
|---|---|---|
| Oclusores da engine | Godot e outras engines que os trazem, cenário comum | baixo, na CPU ou GPU |
| PVS pré-calculado | cenário fixo, câmera no chão, web | quase zero |
| Portais e salas | interior com portas | quase zero |
| Consulta de oclusão na GPU | cenário que muda | um quadro de atraso |

2. **Divida o espaço em células** por onde a câmera passa.
3. **Amostre vários pontos por célula**, inclusive as quinas. Um ponto só esquece o que aparece ao dar um passo para o lado.
4. **Una as listas das células vizinhas** à atual. Resolve a transição sem piscar. Na demo, a união levou a pior foto do passeio de 0,06% para 0,00% de pixels errados e custou 37% a mais de chamadas.
5. **Mantenha sombras em mente:** o prédio escondido ainda pode projetar sombra visível.

## Código

### Three.js: PVS por cor-código (testado na demo)

O three.js não traz occlusion culling. `calcularPVS` pinta cada objeto com o próprio número em RGB, renderiza em 4 direções e lê a imagem. Rode no build da fase, nunca em jogo: `readRenderTargetPixels` espera a GPU e trava o quadro.

```js demo/demo.js#pvs
export function calcularPVS(THREE, renderer, objetos, pontos, px = 512) {
  const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(100, 1, 0.1, 500);
  cena.background = new THREE.Color(0); // 0 é o fundo, por isso o código de cada objeto é índice + 1
  const alvo = new THREE.WebGLRenderTarget(px, px); // 8 bits e sem antialias: misturar cores criaria códigos falsos
  const buf = new Uint8Array(px * px * 4), visiveis = new Set();
  objetos.forEach((o, i) => {
    const id = i + 1, codigo = new THREE.Color((id & 255) / 255, ((id >> 8) & 255) / 255, ((id >> 16) & 255) / 255);
    const pintar = (original) => new THREE.MeshBasicMaterial({ color: codigo, side: original.side }); // o mesmo lado: a placa DoubleSide conta também vista por trás
    o.updateWorldMatrix(true, true);
    const copiar = (m) => { // prédio que vem de um GLB costuma ser um Group com as malhas dentro
      if (m.isMesh) {
        const material = Array.isArray(m.material) ? m.material.map(pintar) : pintar(m.material);
        const copia = m.isInstancedMesh ? new THREE.InstancedMesh(m.geometry, material, m.count) : new THREE.Mesh(m.geometry, material);
        if (m.isInstancedMesh) copia.instanceMatrix = m.instanceMatrix;
        copia.matrixAutoUpdate = false; copia.matrix.copy(m.matrixWorld);
        cena.add(copia);
      }
      for (const filho of m.children) if (filho.visible) copiar(filho); // o que está escondido, como o colisor ou a pasta dele, não tapa a vista
    };
    copiar(o);
  });
  for (const p of pontos) for (let d = 0; d < 4; d++) {
    cam.position.copy(p); cam.rotation.set(0, (d * Math.PI) / 2, 0);
    renderer.setRenderTarget(alvo); renderer.render(cena, cam);
    renderer.readRenderTargetPixels(alvo, 0, 0, px, px, buf);
    for (let i = 0; i < buf.length; i += 4) { const id = buf[i] | (buf[i + 1] << 8) | (buf[i + 2] << 16); if (id) visiveis.add(id - 1); }
  }
  renderer.setRenderTarget(null); alvo.dispose(); cena.traverse((o) => [o.material].flat().forEach((m) => m?.dispose()));
  return visiveis;
}
```

Cada item de `objetos` pode ser um `Mesh`, um `InstancedMesh` ou um `Group` com malhas dentro, como o prédio que vem de um GLB. O que está com `visible = false`, como o colisor ou a pasta dele, não conta. Deixe fora da lista vidro, grade e textura recortada: `calcularPVS` pinta tudo como opaco, e o que está atrás deles sumiria. Deixe fora também linha, ponto e `Sprite`, que ele ignora. O que não está na lista fica sempre visível.

Asse a lista de cada célula e grave em JSON:

```js demo/demo.js#celulas
const LADO = 10; // metros por célula; o centro da célula 0,0 fica em (0, 0)
const indice = (p) => [Math.round(p.x / LADO), Math.round(p.z / LADO)];

/** Assa a lista de cada célula por onde o jogador passa. Amostra o centro e a borda, onde a visão muda mais. */
export function assarCelulas(THREE, renderer, objetos, celulas, altura, folga) {
  const pvs = {}, borda = LADO / 2;
  for (const [cx, cz] of celulas) {
    const pontos = [[0, 0], [folga, borda], [-folga, borda], [folga, -borda], [-folga, -borda]].map(([x, z]) => new THREE.Vector3(cx * LADO + x, altura, cz * LADO + z));
    pvs[`${cx},${cz}`] = [...calcularPVS(THREE, renderer, objetos, pontos)]; // vetor, e não Set, para caber em JSON
  }
  return pvs;
}
```

`folga` é o quanto o jogador se afasta do meio da rua (1,2 m na demo): os pontos de amostra não podem cair dentro de um prédio. Em jogo, carregue o JSON e chame `mostrarVisiveis` quando a câmera mudar de célula:

```js demo/demo.js#jogo
/** Objetos da célula atual e das 8 vizinhas, ou null se o jogador saiu das células assadas. */
export function visiveisDe(pvs, posicao) {
  const [cx, cz] = indice(posicao), uniao = new Set();
  if (!pvs[`${cx},${cz}`]) return null;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const i of pvs[`${cx + dx},${cz + dz}`] ?? []) uniao.add(i);
  return uniao;
}

export function mostrarVisiveis(pvs, posicao, objetos) {
  const v = visiveisDe(pvs, posicao);
  objetos.forEach((o, i) => { o.visible = !v || v.has(i); }); // fora do mapa assado, mostra tudo: lento é melhor que buraco
}
```

A ordem de `objetos` precisa ser a mesma no build e no jogo, porque a lista guarda índices. Se a fase é gerada, grave um nome fixo por objeto.

### Godot 4 (testado em `demo/teste_render.gd`)

Ligue primeiro `rendering/occlusion_culling/use_occlusion_culling` em *Project Settings*. Vem desligado, e sem isso o oclusor não faz nada.

```gdscript demo/teste_render.gd#oclusor
var oclusor := OccluderInstance3D.new()
var caixa := BoxOccluder3D.new()
caixa.size = Vector3(7, 12, 7)  # um pouco menor que o prédio
oclusor.occluder = caixa
predio.add_child(oclusor)
```

No teste, um prédio na frente de 100 caixas, com uma placa ao lado: 102 objetos desenhados sem o oclusor, 2 com ele. Criado por código, o oclusor levou 10 quadros para começar a valer. Com um oclusor de 14 m no prédio de 8 m, a placa também sumiu, embora o jogador a visse.

O editor também gera oclusores a partir das malhas (*Bake Occluders* no `OccluderInstance3D`). O teste roda na CPU; muitos oclusores pequenos custam mais do que economizam.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** marque *Occluder Static* e *Occludee Static* e use *Window → Rendering → Occlusion Culling → Bake*. No Unity 6, o *GPU occlusion culling* do GPU Resident Drawer dispensa o bake.
- **Unreal:** já faz por hardware. Para celular, veja *Precomputed Visibility Volume*.

## Verifique

- Percorra o caminho do jogador comparando a imagem com e sem a técnica, e gire 360° em cada esquina, onde a amostragem falha. A diferença deve ser quase zero em todos os quadros. A demo faz isso em 60 fotos ao longo de 49 m: a pior teve 0,00% dos pixels diferentes. Com a lista da primeira célula usada no passeio inteiro, a pior teve 11%.
- Compare o total: as chamadas caíram mais do que custou o teste? Olhe `renderer.info.render.calls` no three.js e *Debugger → Monitors* no Godot.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs occlusion-culling` e `node bancada/godot.mjs occlusion-culling`.

## Armadilhas

- **Objeto aparece do nada ao virar a esquina:** poucos pontos por célula, ou faltou unir as vizinhas.
- **Some uma fresta de prédio ao longe:** a captura tem menos pixels por grau que a tela do jogo. Na demo, com 256 px em 100° a pior foto errou 0,22% dos pixels; com 512 px, 0,00%.
- **Oclusor maior que a malha** esconde o que deveria ser visto. Faça-o menor.
- **Vidro e grade não são oclusores.** No PVS, deixe-os fora de `objetos`.
- **Porta que abre:** trate como portal, com a lista mudando com o estado.

## Skills vizinhas

`frustum-culling` vem antes. `draw-call-batching` reduz o que sobrou; não funda em uma malha só prédios que seriam escondidos separadamente.
