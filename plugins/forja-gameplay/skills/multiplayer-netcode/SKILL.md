---
name: multiplayer-netcode
description: Escolhe e implementa o modelo de rede do jogo, com servidor que manda, previsão no cliente, reconciliação e interpolação, e traz um simulador de ping e perda. Use quando o outro jogador teleporta, o comando demora, cada tela mostra uma coisa, ou quando pedirem "multiplayer", "online", "netcode", "rollback" ou "co-op".
metadata:
  forja-origem: complementar
  forja-verificacao: script, unreal
---

# Multiplayer netcode

Multiplayer não é uma funcionalidade, é uma arquitetura. Acrescentar depois costuma significar reescrever. A pergunta certa vem antes do código: que tipo de erro este jogo aceita? A resposta escolhe o modelo.

## Quando usar

- Dois ou mais jogadores em máquinas diferentes.
- Antes de escrever o jogo, se online está no plano.

**Não é esta skill:** dois jogadores na mesma tela (`input-handling`); placar on-line (um servidor web simples basta).

## Peça assim

> Quero **[co-op de 4 jogadores, ação em terceira pessoa]**. Recomende o modelo de rede e diga o que fica impossível com ele. Depois faça um protótipo com cubos: servidor que manda, previsão e reconciliação no cliente, os outros interpolados com **[100 ms]** de atraso. Teste com **[150 ms]** de ping e **[5%]** de perda desde o primeiro dia, com queda total de **[2 s]** no meio da corrida e com um cliente que manda comandos 5 vezes mais rápido.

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
4. **Reenvie as entradas pendentes** em todo pacote, até 0,5 s delas. Uma perda deixa de ser um buraco.
5. **Aceite o buraco grande.** Depois de uma queda maior que o reenvio, comandos se perderam de vez. O servidor segue do próximo que chegou e corrige o cliente. Se ele esperar o comando que falta, o jogador fica preso para sempre.
6. **Mostre os outros no passado,** interpolando entre dois estados, com uns 100 ms de atraso.
7. **Para acertar tiros,** o servidor volta o mundo ao momento que o atirador via, com limite de uns 200 ms.
8. **Simule rede ruim sempre,** inclusive o cabo fora da tomada por 2 s. Em `localhost`, tudo funciona.
9. **Valide entradas:** valor, distância e posse. Confirme também o que foi recusado. Sem isso, o cliente nunca é corrigido e continua andando sozinho na tela dele: 15 m em 1 s, no teste.
10. **O tempo é do servidor.** O comando não leva duração: vale sempre um passo fixo. E cada cliente só simula um segundo de jogo por segundo real, com uma folga para pacotes atrasados. Sem esse limite, quem manda mais comandos corre mais rápido.

## Script

```bash
node scripts/rede.mjs --medir --ping 120 --perda 0.05 --queda 2
```

Medido: sem previsão, o comando leva 200 ms para aparecer (mediana de 101 partidas, com ping de 120 ms); com previsão, 17 ms (um quadro), sem correção visível. Em uma queda de 2 s com o jogador correndo a 8 m/s, o servidor volta a obedecer 83 ms depois que a rede volta, com uma única correção de 12 m. Para evitar esse puxão, trave o controle e avise "sem conexão" depois de 0,5 s sem resposta.

`Cliente` e `Servidor`, em [scripts/rede.mjs](scripts/rede.mjs), podem servir de base. Crie um `Servidor` por jogador, chame `servidor.receber(lote)` a cada pacote que chegar e mande de volta `{ seq: servidor.ultimo, estado: servidor.estado }`, que o cliente entrega a `cliente.receber()`, pulando resposta mais velha que a última. O servidor:

```js scripts/rede.mjs#servidor
export class Servidor {
  /** relogio devolve segundos e é o do próprio servidor. Nunca use tempo informado pelo cliente. */
  constructor(estado, relogio = () => performance.now() / 1000) { Object.assign(this, { estado, relogio, ultimo: 0, visto: relogio(), credito: FOLGA }); }
  receber(lote) {
    if (!Array.isArray(lote)) return;                                        // pacote inválido não derruba o servidor
    const agora = this.relogio(); this.credito = Math.min(FOLGA, this.credito + (agora - this.visto)); this.visto = agora;
    for (const c of lote.slice(-REENVIO)) {
      if (!Number.isSafeInteger(c?.seq) || c.seq <= this.ultimo) continue;   // repetido
      this.ultimo = c.seq;                                                   // confirma mesmo com buraco ou recusa, senão o cliente nunca é corrigido
      if (typeof c.entrada !== 'number' || !(Math.abs(c.entrada) <= 1)) continue; // assim também recusa NaN
      if (!(this.credito >= PASSO)) continue;                                // um segundo de jogo por segundo real; com relógio quebrado (NaN), nada anda
      this.credito -= PASSO; this.estado = mover(this.estado, c.entrada);
    }
  }
}
```

Fora do bloco ficam a função `mover(estado, entrada)`, a mesma do cliente, e três constantes: `PASSO` é 1/60 s, `REENVIO` é 30 comandos (0,5 s) e `FOLGA` é 0,6 s, o reenvio inteiro mais 0,1 s para a variação da rede. São pontos de partida. O relógio já vem pronto; se trocar, ele precisa devolver **segundos**, porque em milissegundos o limite some.

No teste, mandar 5 vezes mais comandos por 10 s rende 84 m contra 79 m do jogador honesto. Ficar parado não junta crédito: um minuto de silêncio e uma rajada de 3.600 comandos rendem 4,1 m.

Quem reconecta ganha uma sessão nova: crie `new Servidor(estadoGuardado)` e `new Cliente(estadoGuardado)` juntos, porque a contagem `seq` recomeça do zero nos dois.

O que cada engine já traz (não executado aqui; confirme na sua versão):

- **Godot:** `MultiplayerSpawner`, `MultiplayerSynchronizer` e `@rpc`. Não trazem previsão pronta.
- **Unity:** Netcode for GameObjects (casual) ou Unity Netcode, antes Netcode for Entities (com previsão). A escolha e o código estão em `unity-netcode`.
- **Unreal:** previsão, correção e suavização de personagem já vêm no `CharacterMovementComponent`. O alvo que volta no tempo, não.
- **Web:** WebSocket para turnos e casual; WebRTC ou WebTransport quando a perda atrapalha.

| Sua engine | Abra | Prova |
|---|---|---|
| Unreal | [references/unreal.md](references/unreal.md) | compila e a lógica foi testada; não rodou no editor |

A de Unreal diz o que cada passo já tem pronto, e traz o alvo que volta no tempo para o tiro e a interpolação do que não é personagem. Vida, itens, RPC e salas estão em `unreal-replication`.

## Verifique

- Jogue 10 minutos com 150 ms e 5% de perda: dá para jogar?
- Desligue a rede de um cliente por 2 s, andando: ele volta a responder em menos de 1 s.
- Feche um cliente no meio e traga de volta.
- Grave as duas telas lado a lado e compare quem morreu.
- `node scripts/rede.mjs --teste` passa: 10% de perda, quedas de 0,4 a 8 s, comandos em excesso, rajada depois de silêncio, relógio quebrado e entrada trapaceada.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs multiplayer-netcode` e `node bancada/cpp.mjs multiplayer-netcode`.

## Armadilhas

- **Confiar no cliente** para dano, moeda ou tempo. `dt` mandado pelo cliente vira acelerador, e valor negativo ou `NaN` estraga a simulação.
- **Exigir comando em sequência** (`seq === ultimo + 1`) funciona em todo teste com perda pequena e trava na primeira queda de verdade.
- **Sincronizar tudo, todo quadro.** Envie 20 a 30 vezes por segundo e só o que mudou.
- **TCP em jogo de ação:** um pacote perdido segura todos os outros.
- **Custo de servidor** cresce com o sucesso. Faça a conta por jogador simultâneo antes.
- **Sala vazia no lançamento.** Tenha bots ou modo solo.

## Skills vizinhas

`fixed-timestep` e `game-architecture` são pré-requisitos. `unity-netcode` e `unreal-replication` montam a partida inteira em cada engine. `automated-playtest` pode rodar dois clientes.
