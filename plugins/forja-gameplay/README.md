# forja-gameplay

Sistemas de jogo: arquitetura, tempo fixo, física, input, menus, personagem, câmera, veículo, IA, combate, turnos, inventário, conversas e missões, save e rede.

*In English:* Game systems with tested code: character, camera, input, physics, enemies, combat, turn-based rules, inventory, dialogue, save and netcode. The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.

## Peça assim

- "O pulo do meu personagem está pesado e às vezes não sai."
- "Eu atiro no inimigo e ele só some. Não dá gosto nenhum."
- "Quero salvar o progresso no navegador sem perder nada quando o jogo atualizar."

O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.

## Skills

| Skill | O que faz |
|---|---|
| [`camera-systems`](skills/camera-systems/SKILL.md) | Cria câmera que acompanha sem tremer nem enjoar, com zona morta, antecipação, amortecimento que não depende do FPS, colisão e FOV por velocidade. |
| [`character-controller`](skills/character-controller/SKILL.md) | Cria movimento de personagem com resposta boa, com pulo definido por altura e tempo, tolerância de borda, memória do botão e pulo variável, em um controlador 2D testado. |
| [`combat-system`](skills/combat-system/SKILL.md) | Estrutura combate com quadros de preparo, ativo e recuperação, dano, defesa e atordoamento, e traz um analisador que aponta golpe sem resposta ou dominante. |
| [`dialogue-quests`](skills/dialogue-quests/SKILL.md) | Roda conversa com escolhas e missões, com objetivos contados, prêmio uma vez só, diário e save no meio. |
| [`enemy-ai`](skills/enemy-ai/SKILL.md) | Cria inimigos que parecem espertos e são justos, com percepção gradual, aviso antes do golpe, vez de atacar em grupo e estados testados sem tela. |
| [`fixed-timestep`](skills/fixed-timestep/SKILL.md) | Faz o jogo se comportar igual a 30, 60 ou 144 FPS, com passo de simulação fixo, interpolação no desenho e proteção contra travadas. |
| [`game-architecture`](skills/game-architecture/SKILL.md) | Organiza o código do jogo separando simulação de desenho, com estados claros, eventos e dados fora do código, para o agente testar sem abrir o jogo. |
| [`game-feel`](skills/game-feel/SKILL.md) | Dá peso às ações com pausa no golpe, tremor de câmera controlado, mola de escala, som e partículas no mesmo quadro, na dose certa. |
| [`game-ui`](skills/game-ui/SKILL.md) | Constrói menus que não quebram, com pilha de telas, foco por controle, escala do celular ao ultrawide, lista longa e opções que salvam. |
| [`input-handling`](skills/input-handling/SKILL.md) | Trata teclado, mouse, controle e toque como ações, com zona morta, botão guardado, remapeamento e troca automática de dispositivo. |
| [`inventory-items`](skills/inventory-items/SKILL.md) | Faz a lógica do inventário, com pilhas, itens únicos, equipamento, craft, loja e loot com garantia, sem duplicar nem perder nada. |
| [`multiplayer-netcode`](skills/multiplayer-netcode/SKILL.md) | Escolhe e implementa o modelo de rede do jogo, com servidor que manda, previsão no cliente, reconciliação e interpolação, e traz um simulador de ping e perda. |
| [`physics-fundamentals`](skills/physics-fundamentals/SKILL.md) | Monta a base da física em qualquer engine, com corpo certo, camadas, força, sono e consulta, cada número medido no Godot. |
| [`save-system`](skills/save-system/SKILL.md) | Salva o progresso sem corromper, com gravação atômica, cópia de segurança, versão e migração entre atualizações, em código de Godot testado. |
| [`turn-based-systems`](skills/turn-based-systems/SKILL.md) | Monta jogo por turnos, tático em grade ou de cartas com a regra separada da animação, e com desfazer, reação, prévia do golpe e máquina que joga. |
| [`vehicle-handling`](skills/vehicle-handling/SKILL.md) | Faz carro, moto ou nave ter dirigibilidade boa, com curva de aderência, direção que endurece em alta velocidade, derrapagem controlável e pisos diferentes, com um simulador que mede tudo. |

## O que este plugin roda

São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.

## Instalar

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-gameplay@forja
```

Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).
