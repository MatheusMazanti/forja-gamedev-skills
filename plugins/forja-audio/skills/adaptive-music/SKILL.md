---
name: adaptive-music
description: Faz a trilha acompanhar o jogo com camadas sincronizadas e trocas no compasso, sem corte brusco nem loop cansativo. Use quando a música não muda no combate, corta no meio, repete demais, ou quando pedirem "música dinâmica", "trilha adaptativa", "camadas", "stems" ou "transição de música".
metadata:
  forja-origem: complementar
  forja-verificacao: godot
---

# Adaptive music

A música conta ao jogador o que está acontecendo antes de ele ver. Há duas técnicas, que se combinam: camadas (o mesmo trecho ganha instrumentos) e trechos (a música troca de parte no compasso certo).

## Quando usar

- O jogo alterna calma e perigo, ou muda de fase, clima ou resultado.

**Não é esta skill:** criar sons ou um loop simples (`audio-synthesis`); a música encobre os efeitos (`sound-mix`).

## Peça assim

> Implemente trilha adaptativa em **[Godot 4.8]**: exploração em 3 camadas (base, ritmo, tensão) e combate que entra em até **[1 compasso]**. Tensão de 0 a 1 calculada por **[inimigos alertas e vida]**, com subida em 1 s e descida em 6 s. Vitória toca por cima e volta. **[120 BPM]**, 4/4. Use arquivos de teste até a trilha final chegar.

## Como fazer

1. **Resuma o jogo em um número:** tensão de 0 a 1. A música só lê isso.
2. **Suba rápido, desça devagar.** Combate entra em até 1 s; a calma volta em 5 a 10 s. Sem isso, a música liga e desliga a cada inimigo.
3. **Camadas:** mesmo tempo, tom e duração exata, todas tocando juntas desde o início; só o volume muda.
4. **Trechos:** troque na batida, no compasso ou no fim da frase, conforme a urgência.
5. **Frases curtas** (vitória, descoberta) tocam por cima, com a música 6 dB mais baixa.
6. **Combata o cansaço:** 2 a 4 minutos antes de repetir, camadas que somem, e silêncio de propósito.
7. **Peça a compositores** arquivos separados, com BPM, tom e cauda informados.

## Código

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
var camadas := AudioStreamSynchronized.new()
camadas.stream_count = 2
camadas.set_sync_stream(0, base)
camadas.set_sync_stream(1, tensao)
camadas.set_sync_stream_volume(1, -60.0)          # toca muda, já sincronizada

var musica := AudioStreamInteractive.new()
musica.clip_count = 2
musica.set_clip_name(0, &"exploracao")
musica.set_clip_stream(0, camadas)
musica.set_clip_name(1, &"vitoria")
musica.set_clip_stream(1, vitoria)
musica.add_transition(0, 1, AudioStreamInteractive.TRANSITION_FROM_TIME_NEXT_BAR,
	AudioStreamInteractive.TRANSITION_TO_TIME_START, AudioStreamInteractive.FADE_CROSS, 1.0)
tocador.stream = musica
tocador.play()
# em jogo
camadas.set_sync_stream_volume(1, linear_to_db(maxf(tensao_atual, 0.001)))
(tocador.get_stream_playback() as AudioStreamPlaybackInteractive).switch_to_clip_by_name(&"vitoria")
```

Para a troca cair no compasso, informe BPM e batidas no arquivo importado.

### Navegador

Inicie todos os `AudioBufferSourceNode` com o mesmo `start(t0)`, cada um com o próprio `GainNode`. Mude com `gain.setTargetAtTime(valor, ctx.currentTime, 0.3)`. Para trocar no compasso: `t0 + Math.ceil((agora - t0) / compasso) * compasso`.

Em projeto grande com equipe de som, FMOD ou Wwise fazem isso com editor próprio; confira as licenças.

## Verifique

- Entre e saia do combate 10 vezes em 1 minuto. A música não pode virar sirene.
- Ouça cada emenda isolada, com fone.
- Deixe tocando 15 minutos enquanto faz outra coisa. Irritou?
- Pause o jogo: a música abafa ou para, e volta no ponto certo.

## Armadilhas

- **Iniciar a camada na hora em que ela entra:** sai fora do tempo. Todas tocam desde o começo.
- **MP3 em loop** tem silêncio nas pontas. Use OGG ou WAV.
- **Fade linear em volume** soa como degrau. Trabalhe em decibéis.
- **Duas músicas somadas** em transição longa brigam se os tons forem diferentes.

## Skills vizinhas

`sound-mix` abre espaço para os efeitos. `enemy-ai` informa quantos estão alertas. `audio-synthesis` cria os arquivos de teste.
