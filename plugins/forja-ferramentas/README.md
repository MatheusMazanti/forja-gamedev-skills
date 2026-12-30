# forja-ferramentas

Bibliotecas prontas: Jolt, Terrain3D, Effekseer, Voxel Tools, Recast, Sculta e conexão com engines via MCP.

*In English:* Ready-made libraries for games: Jolt Physics, Terrain3D, Effekseer, Voxel Tools, Recast navigation, and connecting an agent to the engine editor. The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.

## Peça assim

- "O inimigo no Godot 3D não desvia das paredes."
- "Qual física 3D eu uso no three.js para derrubar prédios?"
- "Quero chão que se destrói, com caverna, no Godot."

O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.

## Skills

| Skill | O que faz |
|---|---|
| [`effekseer`](skills/effekseer/SKILL.md) | Usa o editor livre Effekseer para explosões, magias, golpes e rastros em camadas, tocando o efeito em Godot, Unity, Unreal ou web. |
| [`engine-mcp`](skills/engine-mcp/SKILL.md) | Conecta o agente ao editor de Godot, Unity, Unreal ou Blender por MCP, decidindo quando vale a pena e limitando o estrago possível. |
| [`jolt-physics`](skills/jolt-physics/SKILL.md) | Ativa e ajusta o motor de física Jolt no Godot ou na web para pilhas estáveis, veículos, ragdolls e muitos corpos. |
| [`recast-navigation`](skills/recast-navigation/SKILL.md) | Faz inimigos e multidões acharem caminho e desviarem uns dos outros com navmesh do Recast, já embutido em Godot, Unity e Unreal e disponível na web. |
| [`sculta`](skills/sculta/SKILL.md) | Avalia e usa o Sculta, motor de modelagem 3D em Rust feito para agentes, para gerar por texto peças rígidas como caixas, engrenagens, armas e props mecânicos em GLB. |
| [`terrain3d`](skills/terrain3d/SKILL.md) | Cria mapas abertos grandes no Godot com o addon Terrain3D, com escultura, pintura de texturas, vegetação instanciada e LOD automático. |
| [`voxel-tools`](skills/voxel-tools/SKILL.md) | Cria terreno que o jogador cava, constrói e destrói no Godot com o Voxel Tools (godot_voxel), em blocos ou superfície lisa com cavernas. |

## O que este plugin roda

São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.

## Instalar

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-ferramentas@forja
```

Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).
