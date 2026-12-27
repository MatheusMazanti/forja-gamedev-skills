---
name: forja
description: Porta de entrada da Forja. Escolhe quais skills de criação de jogos usar para um pedido e em que ordem. Use no início de qualquer trabalho de jogo, quando o pedido for amplo ("faz um jogo de", "melhora meu jogo", "por onde começo"), quando não souber qual skill se aplica, ou quando pedirem a lista de skills da Forja.
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento
---

# Forja

Este é o índice da biblioteca. Leia o pedido, ache a linha certa, abra de uma a três skills e trabalhe. Abrir dez de uma vez enche o contexto e piora o resultado.

## Quando usar

- Pedido amplo, ou que cruza áreas.
- Dúvida sobre qual skill cobre um assunto.

**Não é esta skill:** o pedido já nomeia a técnica (vá direto a ela); o pedido é vago, mas é sobre um defeito só (`name-the-technique` traduz).

## Peça assim

> Use a Forja. Meu projeto é **[corrida de rali em three.js]** e quero **[que pareça um jogo de verdade]**. Diga em uma linha onde o projeto está, escolha até 3 skills em ordem, explique por que essa ordem, e comece pela primeira. Pare para eu ver depois de cada uma.

## Como fazer

1. **Descubra o ponto em que o projeto está.** Olhe os arquivos antes de perguntar.
2. **Siga a ordem de dependência:** divertido → funciona → bonito → rápido → publicado. Não embeleze o que ainda não segura 2 minutos de jogo.
3. **Escolha até 3 skills** e diga quais.
4. **Aplique uma por vez,** com prova (`agent-build-loop`).
5. **Skill citada que não está instalada?** Veja o plugin na tabela e sugira: `/plugin install <plugin>@forja`.

## Caminhos prontos

| Situação | Sequência |
|---|---|
| Só tenho uma ideia | `game-brief` → `engine-choice` → `core-loop` |
| Protótipo que não diverte | `core-loop` → `game-feel` → `human-playtest` |
| Funciona e é feio (3D) | `visual-upgrade-ladder` → a skill de cada degrau |
| Funciona e é feio (2D) | `pixel-art` → `lighting-2d` → `particles` |
| Tá travando | `performance-triage` → a técnica que ela apontar |
| Corrida | `vehicle-handling` → `camera-systems` → `visual-upgrade-ladder` |
| Plataforma | `character-controller` → `level-design` → `tilemaps` |
| Ação com inimigos | `combat-system` → `enemy-ai` → `difficulty-balance` |
| Mundo aberto no Godot | `terrain3d` → `recast-navigation` → `level-of-detail` |
| O agente vive quebrando o jogo | `agent-build-loop` → `game-architecture` → `automated-playtest` |
| Pronto para publicar na web | `web-publish` → `ci-builds` → `game-telemetry` |
| Pronto para a Steam | `asset-licensing` → `store-page-trailer` → `steam-release` |

## Todas as skills

| Plugin | Skills |
|---|---|
| **forja-nucleo** · método | `forja`, `name-the-technique`, `visual-upgrade-ladder`, `game-brief`, `vertical-slice`, `agent-build-loop`, `project-memory` |
| **forja-design** · decidir o jogo | `core-loop`, `level-design`, `difficulty-balance`, `economy-progression`, `onboarding-tutorial`, `hud-ux`, `narrative-design`, `accessibility` |
| **forja-gameplay** · sistemas | `game-architecture`, `fixed-timestep`, `input-handling`, `character-controller`, `camera-systems`, `vehicle-handling`, `enemy-ai`, `combat-system`, `game-feel`, `save-system`, `multiplayer-netcode` |
| **forja-engines** · onde construir | `engine-choice`, `godot-workflow`, `threejs-workflow`, `unity-workflow`, `unreal-workflow`, `talos-engine` |
| **forja-ferramentas** · bibliotecas | `jolt-physics`, `terrain3d`, `effekseer`, `voxel-tools`, `recast-navigation`, `sculta`, `engine-mcp` |
| **forja-geometria** · forma e mundo | `high-poly-hero`, `procedural-instancing`, `procedural-generation`, `asset-pipeline-3d`, `character-animation` |
| **forja-materiais** · superfície | `procedural-noise`, `normal-maps`, `roughness-maps`, `pbr-textures`, `clear-coat`, `subsurface-scattering`, `trim-sheets` |
| **forja-iluminacao** · luz | `hdri-sky`, `soft-shadows`, `ambient-occlusion`, `planar-reflections`, `volumetric-light` |
| **forja-efeitos** · VFX e pós | `emissive-bloom`, `motion-blur`, `tone-mapping`, `color-grading`, `particles`, `custom-shaders` |
| **forja-2d** · jogo 2D | `pixel-art`, `tilemaps`, `lighting-2d` |
| **forja-audio** · som | `audio-synthesis`, `adaptive-music`, `sound-mix` |
| **forja-performance** · FPS e peso | `performance-triage`, `frustum-culling`, `occlusion-culling`, `draw-call-batching`, `level-of-detail`, `billboard-impostors`, `light-baking`, `object-pooling`, `mesh-quantization`, `texture-compression`, `tree-shaking` |
| **forja-qualidade** · provar | `automated-playtest`, `visual-regression`, `human-playtest`, `bug-hunting` |
| **forja-lancamento** · publicar | `web-publish`, `ci-builds`, `steam-release`, `store-page-trailer`, `asset-licensing`, `game-telemetry` |

## Verifique

- Você disse quais skills escolheu e por quê.
- A primeira entrega aparece na tela ou em um teste, não só em texto.
- Nenhuma skill de arte veio antes de o jogo segurar 2 minutos, a não ser que a pessoa tenha pedido.

## Armadilhas

- **Aplicar tudo.** Um protótipo de fim de semana não precisa de CI, telemetria e LOD.
- **Ignorar o que já existe** no projeto e impor a estrutura da skill.
- **Skill como verdade absoluta.** Os números são pontos de partida, e a pessoa manda.

## Skills vizinhas

`name-the-technique` para um sintoma isolado. `agent-build-loop` para o jeito de trabalhar. `project-memory` para não repetir a conversa na próxima sessão.
