# forja-audio

Som: síntese por código, música adaptativa e mixagem.

*In English:* Game audio: sounds made by code, adaptive music and mixing. The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.

## Peça assim

- "Preciso de sons de pulo e moeda e não tenho nenhum arquivo."
- "Quero trocar a música quando entra o chefe, sem corte feio."
- "No tiroteio vira um barulhão e não dá para ouvir nada."

O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.

## Skills

| Skill | O que faz |
|---|---|
| [`adaptive-music`](skills/adaptive-music/SKILL.md) | Faz a trilha acompanhar o jogo com camadas sincronizadas e trocas no compasso, sem corte brusco nem loop cansativo. |
| [`audio-synthesis`](skills/audio-synthesis/SKILL.md) | Cria efeitos sonoros e música em loop por código, sem banco de sons, com um script que gera WAV ou síntese em tempo real no navegador. |
| [`sound-mix`](skills/sound-mix/SKILL.md) | Equilibra música, efeitos, voz e ambiente para o jogador ouvir o que importa, com grupos, prioridade, abafamento automático e medição dos arquivos. |

## O que este plugin roda

São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.

## Instalar

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-audio@forja
```

Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).
