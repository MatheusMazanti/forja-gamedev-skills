# forja-unreal

Só o que é exclusivo da Unreal: personagem com Enhanced Input, inimigos com IA da engine, replicação e SaveGame, em C++.

*In English:* Unreal Engine 5 projects: character and Enhanced Input, AI, replication and SaveGame. Independent project, not affiliated with Epic Games. The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.

## Peça assim

- "Coloquei um inimigo no mapa, mandei ir até o jogador e ele não se mexe."
- "A vida do personagem não atualiza na tela do outro jogador."
- "No editor o jogo salva. No jogo empacotado, não salva nada."

O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.

## Skills

| Skill | O que faz |
|---|---|
| [`unreal-ai`](skills/unreal-ai/SKILL.md) | Monta a IA da Unreal em C++, com AI Perception, Behavior Tree ou State Tree, EQS e equipes. |
| [`unreal-character-input`](skills/unreal-character-input/SKILL.md) | Monta o personagem na Unreal, em C++, com Enhanced Input, pausa, foco no menu e pulo que não teleporta em rede. |
| [`unreal-replication`](skills/unreal-replication/SKILL.md) | Monta partida em rede na Unreal, com variável replicada, RPC, morte e renascer, Fast Array, salas e troca de fase. |
| [`unreal-savegame`](skills/unreal-savegame/SKILL.md) | Salva fases inteiras na Unreal com USaveGame, slots e o estado de cada ator. |

## O que este plugin roda

São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.

## Instalar

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-unreal@forja
```

Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).
