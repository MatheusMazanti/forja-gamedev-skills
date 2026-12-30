# forja-performance

Mais FPS e build menor: diagnóstico, culling, batching, LOD, impostors, baking, pooling e compressão.

*In English:* Performance: finding the bottleneck, culling, batching, LOD, impostors, baking, pooling and compression. The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.

## Peça assim

- "O jogo engasga quando nascem muitos inimigos."
- "Está lento no celular e não sei por quê."
- "As imagens do jogo pesam 300 MB. Como diminuo?"

O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.

## Skills

| Skill | O que faz |
|---|---|
| [`billboard-impostors`](skills/billboard-impostors/SKILL.md) | Substitui árvores, prédios e plateia distantes por retângulos com fotos do objeto em vários ângulos, cortando mais de 95% dos triângulos. |
| [`draw-call-batching`](skills/draw-call-batching/SKILL.md) | Junta centenas de objetos em poucas chamadas de desenho com BatchedMesh, instancing, fusão de malhas e material compartilhado. |
| [`frustum-culling`](skills/frustum-culling/SKILL.md) | Evita desenhar o que está fora do campo de visão, corrigindo os casos em que o culling automático falha, como lote instanciado gigante, malha única e bounding box errada. |
| [`level-of-detail`](skills/level-of-detail/SKILL.md) | Troca modelos distantes por versões mais simples com base no tamanho em pixels, sem salto visível. |
| [`light-baking`](skills/light-baking/SKILL.md) | Calcula a luz do cenário uma vez e guarda em textura, trocando dezenas de luzes dinâmicas por nenhuma. |
| [`mesh-quantization`](skills/mesh-quantization/SKILL.md) | Reduz o peso das malhas trocando números de 32 bits por inteiros de 8 e 16 bits e aplicando meshopt, com erro medido em milímetros. |
| [`object-pooling`](skills/object-pooling/SKILL.md) | Reaproveita balas, faíscas, inimigos e textos de dano em vez de criar e destruir, eliminando engasgos de coleta de lixo e de instanciação. |
| [`occlusion-culling`](skills/occlusion-culling/SKILL.md) | Deixa de desenhar o que está escondido atrás de paredes e prédios, com PVS calculado antes, portais ou oclusores da engine. |
| [`performance-triage`](skills/performance-triage/SKILL.md) | Descobre por que o jogo está lento antes de otimizar, separando CPU, GPU, memória, engasgos e tamanho de build, e aponta a técnica certa. |
| [`texture-compression`](skills/texture-compression/SKILL.md) | Reduz a memória de vídeo e o download das texturas escolhendo entre KTX2, BC7, ASTC, ETC2 e WebP conforme a plataforma. |
| [`tree-shaking`](skills/tree-shaking/SKILL.md) | Remove do build web o código que o jogo não usa, com números medidos em three.js 0.188 e as causas reais de o bundler não conseguir cortar. |

## O que este plugin roda

São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.

## Instalar

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-performance@forja
```

Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).
