# Adaptive music no navegador (Web Audio)

**Prova:** não executado aqui; confirme na sua versão.

## Camadas

Decodifique tudo antes de começar, com `ctx.decodeAudioData`. Inicie todos os `AudioBufferSourceNode` com o mesmo `start(t0)`, cada um com o próprio `GainNode`. Mude com `gain.setTargetAtTime(valor, ctx.currentTime, 0.3)`.

## Troca no compasso

O instante sai do relógio do áudio, `ctx.currentTime`, e nunca de `setTimeout` ou `performance.now()`: `t0 + Math.ceil((agora - t0) / compasso) * compasso`. Some 0,1 s a `agora`, para dar tempo de agendar, e chame `novo.start(quando)` e `antigo.stop(quando + batida)`, com o ganho do antigo indo a 0 nessa batida.

## Só no navegador

- **O som só começa depois de um toque da pessoa.** Chame `ctx.resume()` no primeiro clique ou tecla, e só então marque `t0`.
- **`AudioBufferSourceNode` toca uma vez só.** Para voltar ao trecho, crie outro com o mesmo buffer.
- **Loop com silêncio no fim:** marque `loopEnd` com o número exato de compassos, em segundos.
