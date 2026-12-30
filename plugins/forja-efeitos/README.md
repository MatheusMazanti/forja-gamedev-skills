# forja-efeitos

Efeitos e pós-processamento: bloom, motion blur, tone mapping, color grading, partículas e shaders.

*In English:* Visual effects: bloom, motion blur, tone mapping, color grading, particles and custom shaders. The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.

## Peça assim

- "O neon da cidade parece adesivo colado na parede."
- "Quero que o inimigo se desmanche aos poucos quando morre."
- "Está tudo estourado: as partes claras perdem o detalhe."

O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.

## Skills

| Skill | O que faz |
|---|---|
| [`color-grading`](skills/color-grading/SKILL.md) | Dá identidade e clima à imagem final com uma LUT de cor, separando o tom das sombras e das luzes, e traz um script que gera o arquivo .cube. |
| [`custom-shaders`](skills/custom-shaders/SKILL.md) | Escreve shaders de jogo próprios, como dissolver, contorno, água com espuma, escudo e holograma, sem perder a luz do material padrão. |
| [`emissive-bloom`](skills/emissive-bloom/SKILL.md) | Faz letreiros, faróis, chamas, lava e magia brilharem de verdade, com emissivo acima de 1,0 e bloom só no que passa do limite. |
| [`motion-blur`](skills/motion-blur/SKILL.md) | Passa sensação de velocidade borrando o cenário na direção do movimento, com o veículo ou personagem nítido. |
| [`particles`](skills/particles/SKILL.md) | Cria neve, poeira, faísca, fumaça e fogo com milhares de partículas em uma chamada de desenho, bordas macias e orçamento de sobreposição. |
| [`tone-mapping`](skills/tone-mapping/SKILL.md) | Comprime a luz HDR para caber na tela sem estourar céu, sol e fogo, escolhendo entre ACES, AgX e Neutral e acertando a exposição. |

## O que este plugin roda

São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.

## Instalar

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-efeitos@forja
```

Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).
