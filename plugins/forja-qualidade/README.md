# forja-qualidade

Prova de que o jogo funciona: playtest automático, regressão visual, caça a bugs e teste com pessoas.

*In English:* Quality: bots that play the game, visual regression, playtesting with people and bug hunting. The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.

## Peça assim

- "Cria um robô que jogue sozinho para achar bug."
- "Às vezes a chave não aparece no baú, e já tentei de tudo."
- "Como sei se meu jogo está divertido?"

O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.

## Skills

| Skill | O que faz |
|---|---|
| [`automated-playtest`](skills/automated-playtest/SKILL.md) | Põe bots para jogar milhares de partidas sem tela e devolve a semente de cada travamento, regra quebrada ou beco sem saída, e testa o build real no navegador. |
| [`bug-hunting`](skills/bug-hunting/SKILL.md) | Encontra a causa de defeito difícil de jogo com reprodução, hipótese, medição e bisseção, em vez de tentativa e erro. |
| [`human-playtest`](skills/human-playtest/SKILL.md) | Organiza teste com pessoas de verdade, com roteiro, o que observar, perguntas que não induzem e como transformar o que se viu em mudanças. |
| [`visual-regression`](skills/visual-regression/SKILL.md) | Compara capturas de tela com imagens aprovadas e aponta a região que mudou, para o visual não piorar sem ninguém notar. |

## O que este plugin roda

São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.

## Instalar

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-qualidade@forja
```

Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).
