# forja-nucleo

Comece aqui: roteador que escolhe a skill certa, tradução de pedido vago em técnica, receitas por gênero, planejamento e ciclo de trabalho do agente.

*In English:* The starting point: routes a vague request to the right technique, plus game brief, milestones, genre recipes and project memory. The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.

## Peça assim

- "Tive uma ideia de jogo de pescaria com fantasma. Me ajuda a organizar?"
- "Quero o jogo mais vivo, só não sei dizer como."
- "Quanto tempo leva para fazer meu jogo sozinho, só nos fins de semana?"

O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.

## Skills

| Skill | O que faz |
|---|---|
| [`agent-build-loop`](skills/agent-build-loop/SKILL.md) | Define o ciclo do agente ao construir jogo, com passo pequeno, execução real, captura de tela, leitura de erros e só então a próxima mudança. |
| [`forja`](skills/forja/SKILL.md) | Porta de entrada da Forja. |
| [`game-brief`](skills/game-brief/SKILL.md) | Transforma uma ideia solta de jogo em um documento de uma página com fantasia, ciclo, pilares, escopo e o que fica de fora. |
| [`genre-recipes`](skills/genre-recipes/SKILL.md) | Dá a receita de cada gênero, com a primeira versão jogável, a ordem dos sistemas, os dados e o que costuma matar o projeto. |
| [`name-the-technique`](skills/name-the-technique/SKILL.md) | Traduz pedido vago ("deixa realista", "tá feio", "corrige o lag", "deixa mais divertido") no termo técnico que resolve, com alvo, número e prova. |
| [`project-memory`](skills/project-memory/SKILL.md) | Mantém o agente coerente entre sessões com um arquivo de contexto do jogo, contendo comandos, convenções, valores ajustados e decisões tomadas. |
| [`vertical-slice`](skills/vertical-slice/SKILL.md) | Planeja o projeto em marcos jogáveis, do protótipo cinza ao lançamento, com critério de corte e de parada em cada um. |
| [`visual-upgrade-ladder`](skills/visual-upgrade-ladder/SKILL.md) | Leva uma cena 3D de "cara de protótipo" a visual de jogo pronto em degraus, na ordem que evita retrabalho, com captura a cada passo. |

## O que este plugin roda

São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.

## Instalar

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-nucleo@forja
```

Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).
