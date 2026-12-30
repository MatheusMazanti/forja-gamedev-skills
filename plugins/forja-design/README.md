# forja-design

Design de jogo: core loop, níveis, dificuldade, economia, tutorial, HUD, narrativa, acessibilidade e idiomas.

*In English:* Game design: core loop, levels, difficulty, economy, tutorial, HUD, narrative, accessibility and localization. The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.

## Peça assim

- "A fase 3 está muito difícil, mas se eu baixo a vida dos inimigos fica fácil demais."
- "Como ensinar a jogar sem um tutorial chato?"
- "Quero meu jogo em inglês, espanhol e japonês."

O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.

## Skills

| Skill | O que faz |
|---|---|
| [`accessibility`](skills/accessibility/SKILL.md) | Torna o jogo jogável para mais gente, com contraste, daltonismo, legendas, remapeamento, redução de movimento e flashes, e traz um verificador de cores. |
| [`core-loop`](skills/core-loop/SKILL.md) | Projeta e testa o ciclo principal do jogo (agir, ver consequência, decidir, repetir) antes de gastar com arte e conteúdo. |
| [`difficulty-balance`](skills/difficulty-balance/SKILL.md) | Ajusta a curva de dificuldade com simulação de jogadores iniciante, médio e experiente, achando saltos e trechos sem tensão antes do teste com pessoas. |
| [`economy-progression`](skills/economy-progression/SKILL.md) | Projeta moedas, preços, níveis e desbloqueios com simulação do tempo entre recompensas, sem muro no meio nem dinheiro sobrando no fim. |
| [`hud-ux`](skills/hud-ux/SKILL.md) | Projeta o HUD e o fluxo de telas que se leem de relance, com informação por urgência, âncoras e área segura em qualquer resolução. |
| [`level-design`](skills/level-design/SKILL.md) | Projeta fases com medidas tiradas do personagem, ensino sem texto, ritmo de tensão e descanso e caminho legível, com um script que calcula vãos e alturas possíveis. |
| [`localization`](skills/localization/SKILL.md) | Prepara o jogo para vários idiomas desde o primeiro dia, com chave no lugar do texto, plural certo, fonte com todas as letras e um script que confere as traduções. |
| [`narrative-design`](skills/narrative-design/SKILL.md) | Conta história pelo que o jogador faz, com premissa curta, diálogo enxuto e ramificação que cabe no orçamento, e traz um validador de diálogos. |
| [`onboarding-tutorial`](skills/onboarding-tutorial/SKILL.md) | Ensina o jogo jogando, com a primeira ação em segundos, uma regra por vez e sem parede de texto. |

## O que este plugin roda

São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.

## Instalar

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-design@forja
```

Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).
