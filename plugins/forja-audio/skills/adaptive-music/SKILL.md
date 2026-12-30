---
name: adaptive-music
description: Faz a trilha acompanhar o jogo com camadas sincronizadas e trocas no compasso, sem corte brusco nem loop cansativo. Use quando a música não muda no combate, corta no meio, repete demais, ou quando pedirem "música dinâmica", "trilha adaptativa", "camadas", "stems" ou "transição de música".
metadata:
  forja-origem: complementar
  forja-verificacao: godot, demo, unity
---

# Adaptive music

A música conta ao jogador o que está acontecendo antes de ele ver. Há duas técnicas, que se combinam: camadas (o mesmo trecho ganha instrumentos) e trechos (a música troca de parte no compasso certo).

## Quando usar

- O jogo alterna calma e perigo, ou muda de fase, clima ou resultado.

**Não é esta skill:** criar sons ou um loop simples (`audio-synthesis`); a música encobre os efeitos (`sound-mix`).

## Peça assim

> Implemente trilha adaptativa em **[Godot 4.8]**: exploração em 3 camadas (base, ritmo, tensão) e combate que entra em até **[1 compasso]**. Tensão de 0 a 1 calculada por **[inimigos alertas e vida]**, com subida em 1 s e descida em 6 s. Vitória entra no compasso, toca uma vez e devolve a música. **[120 BPM]**, 4/4, em OGG com BPM informado. Use arquivos de teste até a trilha final chegar. Prove o instante de cada troca.

## Como fazer

1. **Resuma o jogo em um número:** tensão de 0 a 1. A música só lê isso.
2. **Suba rápido, desça devagar.** Combate entra em até 1 s; a calma volta em 5 a 10 s, no volume das camadas e na troca de trecho. Sem isso, a música liga e desliga a cada inimigo.
3. **Camadas:** mesmo tempo, tom e duração exata, todas tocando juntas desde o início; só o volume muda, a partir da próxima batida. As que se revezam (dia e noite) precisam do mesmo volume médio.
4. **Trechos:** troque na batida, no compasso ou no fim da frase, conforme a urgência.
5. **Vitória e derrota** tomam o lugar da música por uma frase e a devolvem sozinhas. Avisos curtos (descoberta, item raro) tocam por cima, em outro tocador, com a música 6 dB mais baixa.
6. **Combata o cansaço:** 2 a 4 minutos antes de repetir, camadas que somem, e silêncio de propósito.
7. **Feche o laço com a cauda:** toque duas voltas seguidas e repita só a segunda, que já nasce com o fim da primeira por cima do começo.
8. **Peça a compositores** arquivos separados, com BPM, tom e cauda informados. Entregue sem perdas (WAV) e converta para a engine: no Godot, a música vai em OGG, que carrega o BPM.

## Código

O código fica em um arquivo por engine. Abra só o do seu projeto:

| Sua engine | Abra | Prova |
|---|---|---|
| Godot | [references/godot.md](references/godot.md) | executado |
| Navegador (Web Audio) | [references/web.md](references/web.md) | executado |
| Unity | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |

As contas são as mesmas em qualquer uma, no relógio do áudio, e nunca no do quadro:

```text
batida = 60 ÷ BPM        compasso = batida × batidas por compasso
próximo compasso = início + teto((agora + antecedência − início) ÷ compasso) × compasso
volume da camada em dB = 20 × log10(tensão): com 0,5, fica 6 dB abaixo do cheio
revezar duas camadas, x de 0 a 1: ganho de quem sai = cos(x × 90°), de quem entra = sen(x × 90°)
```

Na troca, o trecho novo começa do início, no compasso, e o anterior some em uma batida. Todo loop precisa durar um número inteiro de compassos.

**Engine que só repete o arquivo inteiro:** grave no arquivo a segunda volta sozinha, com a cauda já dobrada. O custo é a música começar com essa cauda por baixo. Para 8 compassos a 120 BPM (16 s):

```bash
ffmpeg -i volta-e-cauda.wav -filter_complex "[0]asplit[a][b];[b]adelay=16000:all=1[c];[a][c]amix=inputs=2:normalize=0:duration=longest,atrim=16:32,asetpts=PTS-STARTPTS" laco.wav
```

Em projeto grande com equipe de som, FMOD ou Wwise fazem isso com editor próprio; confira as licenças.

## Verifique

- Grave a saída e meça: o combate entra em um múltiplo do compasso, e a música volta depois da vitória.
- Entre e saia do combate 10 vezes em 1 minuto. A música não pode virar sirene.
- Ouça cada emenda isolada, com fone. Compare com a música tocada direto, sem laço: a última nota soa igual?
- Deixe tocando 15 minutos enquanto faz outra coisa. Irritou?
- Pause o jogo: a música abafa ou para, e volta no ponto certo.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs adaptive-music` e `node bancada/visual.mjs adaptive-music`.

## Armadilhas

- **Iniciar a camada na hora em que ela entra:** sai fora do tempo. Todas tocam desde o começo.
- **Laço cortado no último compasso:** a cauda da última nota some, e a onda quebrada estala. Repita a segunda volta.
- **Duas camadas trocadas com o mesmo tempo:** no meio, a música inteira cai 3 dB. Use cosseno e seno, ou faça a que entra subir 3 vezes mais rápido.
- **Trecho sem volta programada:** a música acaba junto com a vitória. Marque a volta no momento em que ela entra.
- **Andamento que ninguém informou:** a engine não adivinha o BPM. No Godot, WAV não tem esse campo, e a troca corta na hora.
- **MP3 em loop** ganha silêncio nas pontas: um loop de 16 s saiu do ffmpeg com 39 ms a mais. Parta de WAV.
- **Tensão ligada direto nos decibéis,** de −60 a 0: com 0,5, a camada fica 30 dB abaixo e ninguém a ouve. Converta: 20 × log10(tensão).
- **Duas músicas somadas** em transição longa brigam se os tons forem diferentes.

## Skills vizinhas

`sound-mix` abre espaço para os efeitos. `enemy-ai` informa quantos estão alertas. `audio-synthesis` cria os arquivos de teste, em WAV: no Godot, converta para OGG.
