---
name: multiplayer-netcode
description: Escolhe e implementa o modelo de rede do jogo, com servidor que manda, previsão no cliente, reconciliação e interpolação, e traz um simulador de ping e perda. Use quando o outro jogador teleporta, o comando demora, cada tela mostra uma coisa, ou quando pedirem "multiplayer", "online", "netcode", "rollback" ou "co-op".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Multiplayer netcode

Multiplayer não é uma funcionalidade, é uma arquitetura. Acrescentar depois costuma significar reescrever. A pergunta certa vem antes do código: que tipo de erro este jogo aceita? A resposta escolhe o modelo.

## Quando usar

- Dois ou mais jogadores em máquinas diferentes.
- Antes de escrever o jogo, se online está no plano.

**Não é esta skill:** dois jogadores na mesma tela (`input-handling`); placar on-line (um servidor web simples basta).

## Peça assim

> Quero **[co-op de 4 jogadores, ação em terceira pessoa]**. Recomende o modelo de rede e diga o que fica impossível com ele. Depois faça um protótipo com cubos: servidor que manda, previsão e reconciliação no cliente, os outros interpolados com **[100 ms]** de atraso. Teste com **[150 ms]** de ping e **[5%]** de perda desde o primeiro dia.

## Qual modelo

| Jogo | Modelo | Por quê |
|---|---|---|
| Turnos, cartas | servidor valida cada jogada | simples; latência não importa |
| Co-op casual entre amigos | um jogador é o servidor | sem custo; quem hospeda tem vantagem |
| Ação, tiro | servidor dedicado, previsão e reconciliação | resposta imediata e difícil de trapacear |
| Luta, 1 contra 1 | rollback | exige simulação determinística e rápida |
| Estratégia com mil unidades | lockstep | só envia comandos; exige determinismo total |

## Como fazer

1. **O servidor decide.** O cliente envia intenção ("quero andar para a direita"), nunca resultado ("estou em x=50").
2. **Preveja só o próprio jogador,** com a mesma função do servidor. Diferença de uma linha vira tremor.
3. **Reconcilie:** ao receber o estado oficial, volte a ele e refaça as entradas ainda não confirmadas.
4. **Reenvie as entradas pendentes** em todo pacote. Uma perda deixa de ser um buraco.
5. **Mostre os outros no passado,** interpolando entre dois estados, com uns 100 ms de atraso.
6. **Para acertar tiros,** o servidor volta o mundo ao momento que o atirador via, com limite de uns 200 ms.
7. **Simule rede ruim sempre.** Em `localhost`, tudo funciona.
8. **Valide entradas:** valor, frequência, distância e posse.

## Script

```bash
node scripts/rede.mjs --medir --ping 120 --perda 0.05
```

Medido: sem previsão, o comando leva 200 ms para aparecer; com previsão, 17 ms (um quadro), sem correção visível. `Cliente` e `Servidor` podem servir de base.

- **Godot:** `MultiplayerSpawner`, `MultiplayerSynchronizer` e `@rpc`. Não trazem previsão pronta.
- **Unity:** Netcode for GameObjects (casual) ou Netcode for Entities (com previsão).
- **Unreal:** replicação e previsão de movimento já vêm no `CharacterMovementComponent`.
- **Web:** WebSocket para turnos e casual; WebRTC ou WebTransport quando a perda atrapalha.

## Verifique

- `node scripts/rede.mjs --teste` passa, inclusive com 10% de perda e entrada trapaceada.
- Jogue 10 minutos com 150 ms e 5% de perda: dá para jogar?
- Derrube um cliente no meio e traga de volta.
- Grave as duas telas lado a lado e compare quem morreu.

## Armadilhas

- **Confiar no cliente** para dano, moeda ou tempo.
- **Sincronizar tudo, todo quadro.** Envie 20 a 30 vezes por segundo e só o que mudou.
- **TCP em jogo de ação:** um pacote perdido segura todos os outros.
- **Custo de servidor** cresce com o sucesso. Faça a conta por jogador simultâneo antes.
- **Sala vazia no lançamento.** Tenha bots ou modo solo.

## Skills vizinhas

`fixed-timestep` e `game-architecture` são pré-requisitos. `automated-playtest` pode rodar dois clientes.
