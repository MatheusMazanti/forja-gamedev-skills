# forja-iluminacao

Luz e atmosfera: céu HDRI, sombras suaves, oclusão, reflexos planares e luz volumétrica.

*In English:* Lighting: HDRI sky, soft shadows, ambient occlusion, reflections and volumetric light. The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.

## Peça assim

- "Os carros parecem flutuar na pista."
- "A sombra do personagem tem a borda em escadinha."
- "Quero um céu realista que ilumine a cena."

O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.

## Skills

| Skill | O que faz |
|---|---|
| [`ambient-occlusion`](skills/ambient-occlusion/SKILL.md) | Escurece cantos, frestas e o encontro entre objetos, onde a luz ambiente chega menos, por SSAO na tela ou assado em textura. |
| [`hdri-sky`](skills/hdri-sky/SKILL.md) | Ilumina a cena com um céu HDR, que dá luz ambiente, reflexo e hora do dia de uma vez, e alinha o sol da engine com o sol do céu. |
| [`planar-reflections`](skills/planar-reflections/SKILL.md) | Reflete o cenário em piso molhado, lago, gelo ou espelho, com máscara de poça, ondulação e reforço em ângulo raso. |
| [`soft-shadows`](skills/soft-shadows/SKILL.md) | Prende os objetos ao chão com sombra direcional de borda macia, sol baixo e shadow map bem enquadrado. |
| [`volumetric-light`](skills/volumetric-light/SKILL.md) | Torna visível a luz no ar com névoa baixa, facho de farol, raio de sol entre árvores e profundidade atmosférica. |

## O que este plugin roda

São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.

## Instalar

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-iluminacao@forja
```

Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).
