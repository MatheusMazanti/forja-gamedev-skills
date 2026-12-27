---
name: sound-mix
description: Equilibra música, efeitos, voz e ambiente para o jogador ouvir o que importa, com grupos, prioridade, abafamento automático e medição dos arquivos. Use quando tudo soa alto e embolado, um efeito fura o ouvido, a voz some, há estalos, ou quando pedirem "mixagem", "volume", "ducking" ou "som espacial".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Sound mix

Mixar é decidir o que o jogador não ouve. Em uma luta com 30 sons, ele precisa de três: o ataque que vem, o próprio acerto e o aviso de vida baixa. O resto é ambiente. A maior parte do embolado se resolve com grupos e limite de repetição.

## Quando usar

- Os sons existem e brigam entre si.
- Antes de gravar trailer e antes de publicar.

**Não é esta skill:** criar os sons (`audio-synthesis`); fazer a trilha reagir (`adaptive-music`).

## Peça assim

> Monte a mixagem de **[jogo]**: grupos Música, Efeitos, Voz, Interface e Ambiente, com volume para o jogador em cada um. Rode `scripts/volume.py` nos arquivos e corrija os que fogem mais de 6 dB. Voz abaixa a música em **[8 dB]**. No máximo **[3]** cópias do mesmo efeito ao mesmo tempo. Prioridade: perigo, ação do jogador, resto.

## Como fazer

1. **Meça os arquivos:**

```bash
python3 scripts/volume.py sons/*.wav
```

O script mostra pico, volume médio dos trechos com som, silêncio no começo e estalo nas pontas. Compare arquivos do mesmo tipo entre si: um impacto e uma música não precisam ter o mesmo número.

2. **Crie grupos** com volume independente e um limitador no final.
3. **Ponto de partida:** voz em 0 dB, efeitos do jogador em −6, demais efeitos em −9, música em −12 a −16, ambiente em −18.
4. **Limite cópias.** Dez moedas em 0,1 s somam 20 dB. Toque até 3 e suba a altura a cada uma.
5. **Varie:** 3 a 5 gravações, altura de ±5%, volume de ±2 dB.
6. **Abafe por necessidade:** voz abaixa música; explosão abaixa tudo por 0,3 s.
7. **Espalhe no espaço.** Volume cheio até uns 2 m, silêncio na distância em que deixa de importar. Interface e voz de narrador não são espaciais.
8. **Divida as frequências:** se o grave da música cobre o da explosão, corte a música abaixo de 100 Hz.

- **Godot:** *Audio Buses*, com *Compressor* em *sidechain*, e `max_polyphony` no tocador.
- **Unity:** *Audio Mixer*, com *Duck Volume*. **Unreal:** *Sound Classes*, *Submix* e *Concurrency*.
- **Navegador:** um `GainNode` por grupo e um `DynamicsCompressorNode` no fim.

## Verifique

- Jogue a cena mais cheia de olhos fechados. Você sabe quando vai apanhar?
- Ouça em caixa de celular, fone e TV.
- Nenhum arquivo começa com mais de 30 ms de silêncio: soa como atraso do botão.
- Compare o volume geral com o de um jogo comercial do mesmo gênero.

## Armadilhas

- **Consertar aumentando.** Baixe os outros.
- **Pico em 0 dB em todo arquivo:** a soma distorce. Deixe folga de 6 dB.
- **Opção de volume linear:** converta para decibéis, senão a metade de baixo do controle não faz nada.
- **Som importante só em um ouvido.** Ofereça opção mono.

## Skills vizinhas

`adaptive-music` recebe o abafamento. `game-feel` escolhe os sons de impacto. `accessibility` pede volumes separados e legendas.
