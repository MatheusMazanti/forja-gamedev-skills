---
name: audio-synthesis
description: Cria efeitos sonoros e música em loop por código, sem banco de sons, com um script que gera WAV ou síntese em tempo real no navegador. Use quando o jogo está mudo, faltam efeitos de pulo, moeda, tiro ou explosão, o áudio pesa demais no build, ou quando pedirem "som por código", "chiptune", "sfx" ou "Web Audio".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: script, demo
---

# Audio synthesis

Som é uma lista de números, e uma função pode calculá-la. Para efeitos curtos e estilo retrô, a síntese dá som próprio, sem licença e sem download. O limite é claro: voz, instrumento acústico e ambiente realista pedem gravação.

## Quando usar

- Protótipo mudo. Som provisório já muda a avaliação do jogo.
- Estética arcade, pixel art, ficção científica, interface.
- Build web em que o áudio é a maior fatia.

**Não é esta skill:** a música precisa reagir ao jogo (`adaptive-music`); os sons existem, mas brigam entre si (`sound-mix`).

## Peça assim

> Gere os efeitos **[pulo, pouso, moeda, tiro, dano, explosão]** e um loop de 8 compassos em **[lá menor, 132 BPM]** com `scripts/gerar_som.py`. Faça **[4]** variações dos que tocam em sequência, cada uma em outra altura. Mesmo volume médio em todos, com pico de até −2 dB, sem estalo no início, no fim ou na emenda do loop. Ligue cada som ao evento do jogo e sorteie a variação. Diga o tamanho total.

## Como fazer

1. **Escolha pela função:** o som confirma, avisa ou recompensa. Subida de tom soa positiva; descida soa negativa.
2. **Monte em camadas.** Impacto convincente é ataque (ruído curto e agudo), corpo (tom médio) e peso (grave que desce).
3. **Use envelope sempre.** Começar ou parar fora de zero estala.
4. **Acumule a fase** ao deslizar a frequência: some `f/taxa` a cada amostra. Com `sin(2πf(t)·t)`, um tom que deveria ir de 200 a 800 Hz em 1 s termina em 1900 Hz.
5. **Varie de 3 a 10%** a altura a cada disparo. Repetição idêntica irrita em segundos.
6. **Feche o loop** fazendo a cauda das notas dar a volta para o início.
7. **Comprima para entregar.** WAV é formato de trabalho. No jogo, use OGG ou M4A para música e WAV curto para efeito. No Godot, a música que troca no compasso precisa ser OGG com BPM (`adaptive-music`).

## Script

```bash
python3 scripts/gerar_som.py --lista
python3 scripts/gerar_som.py pulo pouso moeda tiro --variacoes 4 -o sons/
python3 scripts/gerar_som.py musica --bpm 132 --semente 7 -o sons/
```

`--variacoes 4` grava quatro alturas, de −5% a +5%, em passos de 3,3%. No `passo`, que é só ruído, muda o timbre. O script iguala o **volume médio** em −18 dB, e o pico de −2 dB é só o teto: com o mesmo pico, a moeda (onda quadrada) fica 7 dB acima do pouso (ruído). O teto segura dois sons abaixo do alvo: a música, de 0,6 a 2,7 dB, com as lentas mais longe, e o `passo`, até 3,4 dB (medido em 42 músicas de 60 a 180 BPM e em 200 passos). Compense no volume do grupo.

Medido: `pulo.wav` tem 19 KB, `explosao.wav` tem 112 KB, e a música de 14,5 s tem 1,2 MB. O gerador, sem o autoteste, tem menos de 8 KB. Por isso, no navegador, vale levar a receita e não o arquivo.

## Web Audio em tempo real

A demo renderiza quatro pulos com este código em um `OfflineAudioContext` e mede cada um: começa e termina sem degrau, o pico é o volume pedido, o tom sobe 2,4 vezes e cada disparo sai em outra altura. O arquivo é [demo/pulo.js](demo/pulo.js).

```js demo/pulo.js#pulo
/** Um pulo de 0,22 s. destino: o GainNode do volume dos efeitos, se o jogo tiver um. */
export function pulo(ctx, { volume = 0.3, quando = ctx.currentTime, destino = ctx.destination, sorteio = Math.random } = {}) {
  const osc = ctx.createOscillator(), g = ctx.createGain();
  const afinacao = 0.95 + sorteio() * 0.1;                      // cada disparo sai em outra altura
  osc.type = 'square';
  osc.frequency.setValueAtTime(240 * afinacao, quando);
  osc.frequency.exponentialRampToValueAtTime(620 * afinacao, quando + 0.18);
  g.gain.setValueAtTime(0, quando);
  g.gain.linearRampToValueAtTime(volume, quando + 0.005);       // ataque de 5 ms
  g.gain.exponentialRampToValueAtTime(volume * 0.05, quando + 0.21); // cai 26 dB, e a subida do tom continua audível
  g.gain.linearRampToValueAtTime(0, quando + 0.22);             // só a rampa linear aceita zero; sem ela, o som estala ao parar
  osc.connect(g).connect(destino);
  osc.start(quando); osc.stop(quando + 0.23);
}
```

A queda para em 5% do volume, e só depois vai a zero. Com a rampa exponencial direto até 0,0001, o som está mais de 50 dB abaixo do pico quando o tom chega lá em cima, e ninguém ouve a subida. Com 5%, está 20 dB abaixo.

Ao vivo, o navegador só libera o som depois de um gesto: no Chromium 159, conferido em 30/12/2026, o contexto fica em `suspended` até o primeiro clique (bloco não executado na demo, que renderiza sem alto-falante):

```js
const ctx = new AudioContext(); // um só para o jogo inteiro
addEventListener('pointerdown', () => ctx.resume(), { once: true });
```

Depois, `pulo(ctx)` toca na hora. Se o jogo tem um `GainNode` com o volume dos efeitos, passe-o em `destino`.

Para ruído (tiro, explosão), preencha um `AudioBuffer` uma vez e toque com `AudioBufferSourceNode` por um filtro passa-baixa. No Godot, `AudioStreamGenerator` cumpre o papel, mas GDScript por amostra é lento; prefira gerar os WAV.

## Verifique

- `python3 scripts/gerar_som.py --teste` confere, em cada efeito, a altura das variações, o volume contra o do conjunto e o estalo nas pontas. Confere também a afinação, inclusive a do tom que desliza, a emenda do loop e o comando com `--variacoes`.
- Toque o mesmo efeito 10 vezes seguidas. Se irritar, faltam variações.
- Ouça em celular e em fone. Grave abaixo de 100 Hz some no celular: o impacto precisa de corpo médio.
- Feche os olhos e identifique cada evento.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs audio-synthesis` e `node bancada/visual.mjs audio-synthesis`.

## Armadilhas

- **Igualar sons pelo pico** deixa a onda quadrada furando a mixagem: ela tem de 5 a 7 dB a mais de volume médio que os outros efeitos. O script já compensa; na síntese em tempo real, baixe o `volume` dela.
- **`Math.random()` em ruído a cada disparo** cria lixo na memória. Reaproveite o buffer.
- **Música gerada enjoa** depois de alguns minutos. Trate como provisória ou como base para um compositor.

## Skills vizinhas

`sound-mix` equilibra volumes. `adaptive-music` faz a trilha reagir. `game-feel` diz em que quadro o som dispara.
