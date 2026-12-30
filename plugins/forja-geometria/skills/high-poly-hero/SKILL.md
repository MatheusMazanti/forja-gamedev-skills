---
name: high-poly-hero
description: Gasta polígonos onde o olho está, na silhueta, nos chanfros e no recorte de peças do objeto principal, com orçamento por tamanho na tela. Use quando o carro ou personagem parece uma caixa, as quinas são afiadas demais, a roda é um octógono, ou quando pedirem "high poly", "mais detalhe no modelo", "chanfro" ou "bevel".
metadata:
  forja-origem: reel
  forja-fontes: turbo
  forja-verificacao: demo
---

# High-poly hero

O vídeo diz "malha high poly transforma a caixa em carro esportivo". A dica funciona, com uma correção: não é polígono em tudo, é polígono no objeto que ocupa a tela o tempo todo. Material bom não salva uma silhueta quadrada, e nenhum normal map arredonda contorno.

## Quando usar

- O objeto principal ocupa mais de um quinto da altura da tela e parece brinquedo.
- As quinas não pegam luz. Nada no mundo real tem quina de raio zero.

**Não é esta skill:** relevo raso na superfície (`normal-maps`); muitos objetos médios (`procedural-instancing`); o modelo já é pesado e o jogo engasga (`level-of-detail`).

## Peça assim

> Refaça a malha de **[carro do jogador]** com orçamento de **[30 mil]** triângulos. Prioridade: silhueta lateral em curva, caixas de roda recortadas, chanfro de **[1 a 7 cm]** em toda quina visível, rodas com 40 lados e peças separadas (vidro, para-choque, lanterna, placa, retrovisor). Não gaste nada embaixo do carro. Junte as peças por material e instancie as rodas: o carro não pode passar de **[10]** chamadas de desenho. Os outros carros continuam em **[2 mil]**. Mostre a silhueta em preto, a malha em wireframe e as chamadas antes e depois.

## Como fazer

1. **Teste a silhueta em preto.** Se a sombra do objeto não diz o que ele é, corrija a forma antes de qualquer detalhe.
2. **Defina o orçamento pelo tamanho na tela.** Um triângulo menor que uns 10 pixels custa mais do que mostra.
3. **Curva onde há contorno.** Roda, teto e capô são vistos de perfil; o meio da porta não é.
4. **Chanfre toda quina visível.** Um ou dois segmentos bastam. O chanfro cria a linha de brilho que dá escala ao objeto.
5. **Separe peças e materiais.** Vão entre peças, vidro e borracha contam mais que subdivisão.
6. **Junte no fim, por material.** Peça separada serve para modelar; na cena, cada malha solta é uma chamada de desenho. Só fica fora o que se mexe sozinho, como roda e porta.
7. **Remova o que não se vê:** fundo, interior escuro, faces encostadas.
8. **Gere os níveis de LOD** a partir desta malha, não o contrário.

## Código

### Three.js (testado na demo)

```js demo/demo.js#pecas
/** Lataria: o perfil lateral é a silhueta que o jogador reconhece, então recebe curvas de verdade. O resto é extrusão com chanfro. */
function lataria(THREE) {
  const s = new THREE.Shape();
  s.moveTo(-2, 0.42); s.bezierCurveTo(-2.12, 0.72, -2, 0.86, -1.6, 0.9); s.lineTo(-0.7, 0.98); // frente e capô
  s.lineTo(1.7, 0.98); s.bezierCurveTo(2.02, 0.96, 2.06, 0.8, 2, 0.42);                        // traseira
  for (const z of [1.25, -1.25]) { s.lineTo(z + 0.46, 0.42); s.absarc(z, 0.4, 0.46, 0, Math.PI, false); } // caixas de roda
  s.lineTo(-2, 0.42);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.62, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.07, bevelSegments: 4, curveSegments: 20 });
  return g.translate(0, 0, -0.81).rotateY(-Math.PI / 2); // centro na origem, frente em -z
}

/** Junta as peças que usam o mesmo material em uma geometria só: cada malha solta é uma chamada de desenho. */
function juntarPorMaterial(mergeGeometries, pecas) {
  const grupos = new Map();
  for (const [geo, material] of pecas) {
    if (!grupos.has(material)) grupos.set(material, []);
    grupos.get(material).push(geo.index ? geo.toNonIndexed() : geo); // mergeGeometries não mistura com e sem índice
  }
  return [...grupos].map(([material, geos]) => [mergeGeometries(geos), material]);
}
```

- Peça solta com quina suave: `new RoundedBoxGeometry(largura, altura, fundo, segmentos, raio)`, de `three/addons/geometries/RoundedBoxGeometry.js`.
- Pneu: `new THREE.TorusGeometry(0.28, 0.115, 14, 40)`. A borda arredondada lê melhor que um cilindro.
- `mergeGeometries` vem de `three/addons/utils/BufferGeometryUtils.js`.

O carro completo está em [demo/demo.js](demo/demo.js), na função `carroHeroi`. Medido na demo, contra o carro de caixas que ele substitui:

| | Caixas | Destaque |
|---|---|---|
| Triângulos na cena | 2.426 | 15.194 (12.768 a mais, todos no carro) |
| Chamadas de desenho do carro | 9 | 9 |
| Contorno lateral em curva ou rampa | 4% | 50% |
| Quina viva visível na lataria (o chanfro abaixo de 5 mm conta como quina, porque não aparece) | 26,6 m | 0 m |

As chamadas não subiram porque as peças foram juntadas por material e as quatro rodas são instâncias. Com cada peça solta, o mesmo carro gastaria 42 chamadas.

### Modelador ou IA

Para forma orgânica (personagem, criatura), código não resolve: use modelagem, escultura com retopologia ou um gerador 3D, e passe por `asset-pipeline-3d`. Para peças mecânicas por código, veja `sculta`. No Blender, os modificadores *Bevel* (com *Harden Normals*) e *Weighted Normal* fazem o passo 4 sem mexer na malha base.

## Valores de partida

| Objeto | PC e console | Celular e web |
|---|---|---|
| Destaque (jogador, chefe) | 30 a 100 mil | 8 a 20 mil |
| Coadjuvante próximo | 5 a 15 mil | 2 a 5 mil |
| Objeto de cenário | 200 a 2 mil | 100 a 800 |
| Roda (lados) | 32 a 48 | 20 a 24 |

São faixas de partida; quem decide é a medição no aparelho alvo.

## Verifique

- A silhueta em preto é reconhecível a 64 pixels.
- Em wireframe na distância do jogo, a malha não vira uma mancha sólida.
- Cada quina visível mostra uma linha de luz ao girar o objeto.
- Só o objeto de destaque ganhou triângulos, e as chamadas de desenho não subiram junto.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs high-poly-hero`.

## Armadilhas

- **Subdividir a caixa:** quadruplica os triângulos e a silhueta continua quadrada.
- **Dezenas de malhas soltas:** cada raio de roda vira uma chamada, e o carro pesa mais no processador do que na placa de vídeo. Junte por material.
- **Sombreado estranho no chanfro:** normais médias em face grande. Use normais ponderadas por área.
- **Malha de IA com 500 mil triângulos** e sem peças separadas não aceita material, animação nem LOD. Faça retopologia.

## Skills vizinhas

`clear-coat` realça as curvas prontas. `level-of-detail` protege o desempenho. `mesh-quantization` reduz o arquivo.
