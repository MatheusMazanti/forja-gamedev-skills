# forja-materiais

Superfícies convincentes: ruído procedural, normal, roughness, PBR, verniz, subsurface e trim sheets.

*In English:* Materials: procedural noise, normal and roughness maps, PBR textures, clear coat, subsurface scattering and trim sheets. The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.

## Peça assim

- "Tudo no meu jogo parece de plástico."
- "A rachadura do chão está chapada. Quero relevo sem pesar."
- "Dá para usar uma textura só para as casas da rua inteira?"

O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.

## Skills

| Skill | O que faz |
|---|---|
| [`clear-coat`](skills/clear-coat/SKILL.md) | Adiciona a camada de verniz transparente sobre a tinta, com reflexo nítido por cima de uma base fosca ou metálica. |
| [`normal-maps`](skills/normal-maps/SKILL.md) | Cria relevo fino (rachaduras, sulcos de pneu, poros, costuras) sem adicionar polígonos, gerando e aplicando normal maps. |
| [`pbr-textures`](skills/pbr-textures/SKILL.md) | Monta um conjunto coerente de mapas PBR (cor, normal, roughness, metal, oclusão) para tijolo, ferrugem, concreto, madeira ou metal riscado, com espaço de cor certo e empacotamento ORM. |
| [`procedural-noise`](skills/procedural-noise/SKILL.md) | Quebra superfícies de cor chapada com ruído em várias escalas, calculado no shader ou assado em textura, sem baixar nenhuma imagem. |
| [`roughness-maps`](skills/roughness-maps/SKILL.md) | Varia o brilho dentro da mesma superfície para separar pista molhada de seca, gelo de borracha, metal gasto de tinta. |
| [`subsurface-scattering`](skills/subsurface-scattering/SKILL.md) | Faz a luz parecer entrar no material e sair em outro ponto, dando vida a neve, pele, cera, folha, mármore e gelatina. |
| [`trim-sheets`](skills/trim-sheets/SKILL.md) | Cobre uma rua, prédio ou nave inteira com uma única textura dividida em faixas, posicionando a UV de cada peça na faixa certa. |

## O que este plugin roda

São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.

## Instalar

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-materiais@forja
```

Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).
