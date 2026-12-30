# forja-2d

Jogos 2D: pixel art, animação de sprites, fases em blocos e luz com clima.

*In English:* 2D games: pixel art, sprite animation, tilemaps and 2D lighting. The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.

## Peça assim

- "Os sprites vieram cada um com pixel de um tamanho. Conserta?"
- "O sprite fica preso no primeiro quadro da corrida."
- "Quero uma fase de noite, com luz nos postes."

O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.

## Skills

| Skill | O que faz |
|---|---|
| [`lighting-2d`](skills/lighting-2d/SKILL.md) | Dá clima e profundidade a jogo 2D com luz pontual, sombra projetada, normal map em sprite, parallax e cor por hora do dia. |
| [`pixel-art`](skills/pixel-art/SKILL.md) | Cria e prepara pixel art nítida, com paleta limitada, tamanho único de pixel, escala inteira e limpeza de sprite gerado por IA, com um verificador de PNG. |
| [`sprite-animation-2d`](skills/sprite-animation-2d/SKILL.md) | Anima sprites com âncora no pé, golpe no quadro certo e troca de estados, e desenha personagem e cenário 2D por código, sem imagem. |
| [`tilemaps`](skills/tilemaps/SKILL.md) | Monta fases 2D em blocos, com camadas, colisão e mapa em letras que o agente escreve, em código testado de Godot e de Canvas 2D. |

## O que este plugin roda

São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.

## Instalar

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-2d@forja
```

Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).
