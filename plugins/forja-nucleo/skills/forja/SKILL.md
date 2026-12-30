---
name: forja
description: Porta de entrada da Forja. Escolhe quais skills de criação de jogos usar para um pedido e em que ordem. Use no início de qualquer trabalho de jogo, quando o pedido for amplo ("faz um jogo de", "melhora meu jogo", "por onde começo"), quando não souber qual skill se aplica, ou quando pedirem a lista de skills da Forja.
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento
---

# Forja

Este é o índice da biblioteca. Leia o pedido, ache a linha certa, abra de uma a três skills e trabalhe. Abrir dez de uma vez enche o contexto e piora o resultado. Um jogo inteiro passa por umas vinte, em etapas de até três: o caminho está pronto abaixo.

O código de Godot e de web das skills roda nos testes da biblioteca. O de Unity e Unreal não foi executado no editor, nem o de Roblox no Studio: confirme na sua versão.

## Quando usar

- Pedido amplo, ou que cruza áreas.
- Dúvida sobre qual skill cobre um assunto.

**Não é esta skill:** o pedido já nomeia a técnica (vá direto a ela); o pedido é vago, mas é sobre um defeito só (`name-the-technique` traduz).

## Peça assim

> Use a Forja. Meu projeto é **[corrida de rali em three.js]** e quero **[que pareça um jogo de verdade]**. Diga em uma linha onde o projeto está, escolha até 3 skills em ordem, explique por que essa ordem, e comece pela primeira. Pare para eu ver depois de cada uma.

## Como fazer

1. **Descubra a engine pelos arquivos,** na tabela abaixo, antes de perguntar.
2. **Descubra o ponto em que o projeto está.** Rode o jogo, ou leia a cena principal.
3. **Siga a ordem de dependência:** divertido → funciona → bonito → rápido → publicado. Não embeleze o que ainda não segura 2 minutos de jogo.
4. **Escolha até 3 skills por vez** e diga quais. Acabou uma etapa, escolha as da próxima.
5. **Abra só o código da engine do projeto.** Quando a skill tem `references/unity.md`, `unreal.md`, `godot.md` ou `web.md`, leia o `SKILL.md` e o arquivo da engine, e nenhum dos outros.
6. **Não há código para a sua engine?** Use a técnica, a ordem e os números, escreva o código da engine e diga à pessoa que essa parte não foi testada pela Forja.
7. **Aplique uma por vez,** com prova (`agent-build-loop`).
8. **Skill citada que não está instalada?** Veja o plugin na tabela do fim e sugira: `/plugin install <plugin>@forja`.

## Qual é a engine

| No projeto | Engine | Comece por | Código nas skills |
|---|---|---|---|
| `ProjectSettings/ProjectVersion.txt` | Unity, e a versão exata está nele | `unity-workflow` | `references/unity.md` |
| `project.godot` | Godot; `config/features` diz a versão | `godot-workflow`; com `.csproj`, `godot-csharp` | `references/godot.md` |
| `*.uproject` | Unreal; `EngineAssociation` diz a versão | `unreal-workflow` | `references/unreal.md` |
| `package.json` com `three` | three.js | `threejs-workflow` | `references/web.md` |
| `package.json` com `phaser`, ou `phaser.min.js` no HTML | Phaser | `phaser-workflow` | `references/web.md` |
| `package.json` com `pixi.js`, ou só um `index.html` | web em 2D | `game-architecture` | `references/web.md` |
| `*.project.json` do Rojo, `*.rbxl` ou `*.server.luau` | Roblox | `roblox-workflow` | nenhuma: o código está em `assets/projeto` dela |
| nada disso | ainda não há engine | `engine-choice`; para web 2D pequeno, o caminho abaixo | |

O plugin oficial da engine soma com a Forja: ele cuida do editor e dos pacotes, e a Forja, da técnica. O `unity-workflow` e o `unreal-workflow` dizem qual instalar.

## Jogo web pequeno, do zero ao publicado

Para jogo 2D no navegador, sem biblioteca, com uma fase ou uma partida curta. Uma etapa por vez: abra as skills dela, leia só o que a tabela diz e passe à seguinte quando a última coluna for verdade. Com Phaser, a etapa 1 é `phaser-workflow`.

| Etapa | Abra, nesta ordem | Leia só | Passe adiante quando |
|---|---|---|---|
| 1. Começo | `genre-recipes` → `game-architecture` | a ficha do gênero → `references/web.md`, e copie o jogo pronto com `scripts/comecar.mjs` | o exemplo abre no computador e no celular |
| 2. A regra | `core-loop` → `character-controller`, se há pulo | *Como fazer*, 1 a 4 → `references/web.md` | jogar com formas lisas segura 2 minutos |
| 3. A fase | `level-design` → `tilemaps` | *Como fazer*, 1 a 3 → `references/web.md` | há começo, meio e fim |
| 4. A prova | `automated-playtest` → `difficulty-balance` | *Script* → *Como fazer*, 1 a 4 | um robô termina o jogo, e outro, distraído, perde |
| 5. A sensação | `camera-systems` → `game-feel` → `particles` | `references/web.md` das duas primeiras → `references/2d.md` | cada ação responde na tela |
| 6. A cara | `sprite-animation-2d` → `lighting-2d` | `references/desenho-por-codigo.md` → *Como fazer*, 1 a 4 | uma captura pequena mostra quem é o herói e o que mata |
| 7. O som | `audio-synthesis` → `sound-mix` | *Efeito com nota* e *Música em laço* → *Web Audio* | de olhos fechados, dá para saber o que aconteceu |
| 8. Quem chega | `onboarding-tutorial` → `game-ui` → `accessibility` | *Como fazer* → `references/web.md` → *Essencial* | alguém joga até o fim sem você falar |
| 9. No ar | `web-publish` → `human-playtest` | *Como fazer* → *Como fazer* e *Perguntas* | o link abre no celular de outra pessoa |

Entrada, recorde e pausa já vêm no jogo pronto da etapa 1: só abra `input-handling` para controle e botões na tela, e `save-system` para guardar mais que recorde e opções. Se engasgar em qualquer etapa, `performance-triage`. Texto em dois idiomas pede `localization` na etapa 8.

## Jogo 3D web pequeno, do zero ao publicado

Para jogo 3D no navegador, em three.js, com uma fase, uma pista ou uma partida curta. Uma etapa por vez, como no caminho de cima. A base da etapa 1 já traz montados céu, sombra, névoa, brilho, três níveis de qualidade, pausa, toque, som e recorde: abra a skill de cada um só para mudar, e veja em que arquivo mexer na tabela de `references/base-3d.md`.

| Etapa | Abra, nesta ordem | Leia só | Passe adiante quando |
|---|---|---|---|
| 1. Começo | `genre-recipes` → `threejs-workflow` | a ficha do gênero → `references/base-3d.md`, e copie `assets/base-3d` | `npm run teste` passa, e o exemplo abre no computador e no celular |
| 2. A regra | `core-loop` → `character-controller`, ou `vehicle-handling` se há veículo | *Como fazer*, 1 a 4 → `references/web.md` | jogar com formas lisas segura 2 minutos |
| 3. A prova | `camera-systems` → `automated-playtest` → `difficulty-balance` | `references/web.md` → *Script* → *Como fazer*, 1 a 4 | o perigo aparece na tela antes de chegar, um robô termina o jogo, e outro, distraído, perde |
| 4. Forma e luz | `visual-upgrade-ladder` → `procedural-instancing` → `hdri-sky` | *A ordem* → *Three.js* → `references/web.md` | a captura, ainda sem textura, já parece um lugar |
| 5. Superfície | `procedural-noise` → `roughness-maps` → `clear-coat` ou `planar-reflections`, se há lataria ou água | *Three.js* de cada uma | cada material se reconhece em uma captura de 200 px de largura |
| 6. A sensação | `game-feel` → `particles` → `emissive-bloom` | `references/web.md` → *Three.js* das duas | cada ação responde na tela |
| 7. O som | `audio-synthesis` → `sound-mix` | *Web Audio em tempo real* → *Web Audio* | de olhos fechados, dá para saber o que aconteceu |
| 8. Aparelho fraco | `performance-triage` → a técnica que ela apontar | *Qualidade automática* e *Qual técnica usar* | no celular mais simples que você tiver, o nível leve não engasga, e trocar de nível não aumenta a memória |
| 9. Quem chega | `onboarding-tutorial` → `game-ui` → `accessibility` | *Como fazer* → `references/web.md` → *Essencial* | alguém joga até o fim sem você falar |
| 10. No ar | `web-publish` → `human-playtest` | *Como fazer* → *Como fazer* e *Perguntas* | o link abre no celular de outra pessoa |

A arte vem depois da etapa 3. Modelo pronto em arquivo entra na 4, com `asset-pipeline-3d` e `mesh-quantization`.

## Caminhos prontos

Por momento do projeto:

| Situação | Sequência |
|---|---|
| Só tenho uma ideia | `game-brief` → `engine-choice` → `core-loop` |
| Quero um jogo tipo X, ou de um gênero conhecido | `genre-recipes`, com uma ficha só → a primeira skill da ordem dela |
| Protótipo que não diverte | `core-loop` → `game-feel` → `human-playtest` |
| Funciona e é feio (3D) | `visual-upgrade-ladder` → a skill de cada degrau |
| Funciona e é feio (2D), com arte em pixel | `pixel-art` → `sprite-animation-2d` → `lighting-2d` → `particles` |
| Funciona e é feio (2D), sem arte nenhuma | `sprite-animation-2d` (direto em `references/desenho-por-codigo.md`) → `particles` (`references/2d.md`) → `game-feel` → `lighting-2d` |
| Tá travando | `performance-triage` → a técnica que ela apontar |
| O agente vive quebrando o jogo | `agent-build-loop` → `game-architecture` → `automated-playtest` |
| Pronto para publicar na web | `web-publish` → `ci-builds` → `game-telemetry` |
| Pronto para a Steam | `asset-licensing` → `store-page-trailer` → `steam-release` |
| Pronto para o celular | `age-rating-compliance` → `store-page-trailer` → `mobile-release` |

Por gênero. A receita completa de cada um (primeira versão jogável, ordem dos sistemas, dados e como testar) está em `genre-recipes`; esta tabela é só o atalho:

| Gênero | Sequência |
|---|---|
| Plataforma, metroidvania | `character-controller` → `level-design` → `tilemaps` |
| Ação, luta, soulslike | `combat-system` → `enemy-ai` → `difficulty-balance` |
| Tiro e terror em primeira pessoa | `camera-systems` → `enemy-ai` → `volumetric-light` → `sound-mix` |
| Corrida | `vehicle-handling` → `camera-systems` → `visual-upgrade-ladder` |
| RPG por turnos, tático, cartas | `turn-based-systems` → `automated-playtest` → `game-ui` → `save-system` |
| Aventura, visual novel | `dialogue-quests` → `save-system` → `game-ui` |
| Roguelike | `combat-system` → `enemy-ai` → `game-architecture` → `procedural-generation` |
| Puzzle | `core-loop` → `onboarding-tutorial` → `level-design` |
| Idle, tycoon, gestão | `economy-progression` → `save-system` → `hud-ux` |
| Bullet hell, survivors-like | `object-pooling` → `game-feel` → `difficulty-balance` |
| Mundo aberto | `level-of-detail` → `procedural-instancing` → `recast-navigation`; no Godot, some `terrain3d` |

Por plataforma:

| Alvo | Sequência |
|---|---|
| Unity | `unity-workflow` → a skill do sistema, com `references/unity.md` |
| Unreal | `unreal-workflow` → a skill do sistema, com `references/unreal.md` |
| Celular | `input-handling` (toque) → `game-ui` (escala e área segura) → `performance-triage` → `mobile-release` |
| Online com outras pessoas | `multiplayer-netcode` → na Unity, `unity-netcode`; na Unreal, `unreal-replication` → `fixed-timestep` |
| Navegador | `threejs-workflow` (3D), `phaser-workflow` (2D) ou `game-architecture` (2D sem biblioteca) → `web-publish` → `tree-shaking` |
| Roblox | `roblox-workflow` → `monetization-iap` → `age-rating-compliance` |
| VR e AR | `xr-games` → `performance-triage` → `physics-fundamentals` |

## Todas as skills

| Plugin | Skills |
|---|---|
| **forja-nucleo** · método | `forja`, `name-the-technique`, `visual-upgrade-ladder`, `game-brief`, `genre-recipes`, `vertical-slice`, `agent-build-loop`, `project-memory` |
| **forja-design** · decidir o jogo | `core-loop`, `level-design`, `difficulty-balance`, `economy-progression`, `onboarding-tutorial`, `hud-ux`, `narrative-design`, `accessibility`, `localization` |
| **forja-gameplay** · sistemas | `game-architecture`, `fixed-timestep`, `physics-fundamentals`, `input-handling`, `game-ui`, `character-controller`, `camera-systems`, `vehicle-handling`, `enemy-ai`, `combat-system`, `turn-based-systems`, `inventory-items`, `dialogue-quests`, `game-feel`, `save-system`, `multiplayer-netcode` |
| **forja-engines** · onde construir | `engine-choice`, `godot-workflow`, `godot-csharp`, `threejs-workflow`, `phaser-workflow`, `unity-workflow`, `unreal-workflow`, `roblox-workflow`, `xr-games` |
| **forja-unity** · só para Unity | `unity-tests-ci`, `unity-addressables-build-size`, `unity-netcode` |
| **forja-unreal** · só para Unreal | `unreal-character-input`, `unreal-ai`, `unreal-replication`, `unreal-savegame` |
| **forja-ferramentas** · bibliotecas | `jolt-physics`, `terrain3d`, `effekseer`, `voxel-tools`, `recast-navigation`, `sculta`, `engine-mcp` |
| **forja-geometria** · forma e mundo | `high-poly-hero`, `procedural-instancing`, `procedural-generation`, `asset-pipeline-3d`, `blender-automation`, `character-animation` |
| **forja-materiais** · superfície | `procedural-noise`, `normal-maps`, `roughness-maps`, `pbr-textures`, `clear-coat`, `subsurface-scattering`, `trim-sheets` |
| **forja-iluminacao** · luz | `hdri-sky`, `soft-shadows`, `ambient-occlusion`, `planar-reflections`, `volumetric-light` |
| **forja-efeitos** · VFX e pós | `emissive-bloom`, `motion-blur`, `tone-mapping`, `color-grading`, `particles`, `custom-shaders` |
| **forja-2d** · jogo 2D | `pixel-art`, `sprite-animation-2d`, `tilemaps`, `lighting-2d` |
| **forja-audio** · som | `audio-synthesis`, `adaptive-music`, `sound-mix` |
| **forja-performance** · FPS e peso | `performance-triage`, `frustum-culling`, `occlusion-culling`, `draw-call-batching`, `level-of-detail`, `billboard-impostors`, `light-baking`, `object-pooling`, `mesh-quantization`, `texture-compression`, `tree-shaking` |
| **forja-qualidade** · provar | `automated-playtest`, `visual-regression`, `human-playtest`, `bug-hunting` |
| **forja-lancamento** · publicar | `web-publish`, `ci-builds`, `steam-release`, `mobile-release`, `monetization-iap`, `age-rating-compliance`, `store-page-trailer`, `asset-licensing`, `game-telemetry` |

## Verifique

- Você disse a engine, a versão e em que arquivo leu isso.
- Você disse quais skills escolheu e por quê.
- A primeira entrega aparece na tela ou em um teste, não só em texto.
- Nenhuma skill de arte veio antes de o jogo segurar 2 minutos, a não ser que a pessoa tenha pedido.

## Armadilhas

- **Aplicar tudo.** Um protótipo de fim de semana não precisa de CI, telemetria e LOD.
- **Ignorar o que já existe** no projeto e impor a estrutura da skill.
- **Skill como verdade absoluta.** Os números são pontos de partida, e a pessoa manda.

## Skills vizinhas

`name-the-technique` para um sintoma isolado. `agent-build-loop` para o jeito de trabalhar. `project-memory` para não repetir a conversa na próxima sessão.
