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

> Implemente trilha adaptativa em **[Godot 4.8]**: exploração em 3 camadas (base, ritmo, tensão) e combate que entra em até **[1 compasso]**. Tensão de 0 a 1 calculada por **[inimigos alertas e vida]**, com subida em 1 s e descida em 6 s. Vitória entra no compasso, toca uma vez e devolve a música. **[120 BPM]**, 4/4, em OGG com BPM informado. Use arquivos de teste até a trilha final chegar. Prove o instante de cada troca.

## Como fazer

1. **Resuma o jogo em um número:** tensão de 0 a 1. A música só lê isso.
2. **Suba rápido, desça devagar.** Combate entra em até 1 s; a calma volta em 5 a 10 s. Sem isso, a música liga e desliga a cada inimigo.
3. **Camadas:** mesmo tempo, tom e duração exata, todas tocando juntas desde o início; só o volume muda.
4. **Trechos:** troque na batida, no compasso ou no fim da frase, conforme a urgência.
5. **Vitória e derrota** tomam o lugar da música por uma frase e a devolvem sozinhas. Avisos curtos (descoberta, item raro) tocam por cima, em outro tocador, com a música 6 dB mais baixa.
6. **Combata o cansaço:** 2 a 4 minutos antes de repetir, camadas que somem, e silêncio de propósito.
7. **Peça a compositores** arquivos separados, com BPM, tom e cauda informados. No Godot, a música vai em OGG: é o arquivo que carrega o BPM.

## Código

### Godot 4.8 (testado em `demo/teste.gd`)

A troca no compasso depende do BPM do arquivo, e `AudioStreamWAV` não tem BPM. Com WAV, a mesma regra corta a música na hora, sem erro nem aviso. Converta e informe o andamento:

```bash
ffmpeg -i exploracao.wav -c:a libvorbis -q:a 4 exploracao.ogg
```

No editor, abra o OGG em *Import → Advanced* e preencha BPM, Beat Count e Bar Beats. Sem o editor, rode `godot --headless --import`, mude estas linhas de `exploracao.ogg.import` e rode de novo:

```ini demo/importar.ini#import
loop=true
bpm=120
beat_count=32
```

`beat_count` diz em que batida o loop recomeça: 32 batidas são 8 compassos de 4. Sem ele, o loop só volta no fim do arquivo, com a cauda junto. `bar_beats` já vem em 4; mude se a música for em 3.

O nó abaixo é a trilha inteira. Ele fica em `demo/trilha.gd`.

```gdscript demo/trilha.gd#trilha
extends AudioStreamPlayer
# Trilha adaptativa: camadas que entram com a tensão, combate no compasso e vitória que devolve a música.

enum Trecho { EXPLORACAO, COMBATE, VITORIA }

var camadas := AudioStreamSynchronized.new()
var destino := Trecho.EXPLORACAO

func montar(base: AudioStream, perigo: AudioStream, combate: AudioStream, vitoria: AudioStream) -> void:
	for faixa in [base, combate]:
		if not faixa.get("bpm"): # WAV não tem esse campo, e a engine não avisa
			push_warning("Trilha sem BPM: a troca vai cortar na hora, fora do compasso.")
	camadas.stream_count = 2
	camadas.set_sync_stream(0, base)
	camadas.set_sync_stream(1, perigo)
	camadas.set_sync_stream_volume(1, -60.0) # toca muda desde o início, já sincronizada
	var musica := AudioStreamInteractive.new()
	musica.clip_count = 3
	musica.set_clip_stream(Trecho.EXPLORACAO, camadas)
	musica.set_clip_stream(Trecho.COMBATE, combate)
	musica.set_clip_stream(Trecho.VITORIA, vitoria)
	# Uma regra para todos: espera o compasso, começa o próximo do início e some com o anterior em 1 batida.
	musica.add_transition(AudioStreamInteractive.CLIP_ANY, AudioStreamInteractive.CLIP_ANY,
		AudioStreamInteractive.TRANSITION_FROM_TIME_NEXT_BAR, AudioStreamInteractive.TRANSITION_TO_TIME_START,
		AudioStreamInteractive.FADE_AUTOMATIC, 1.0)
	# Sem esta linha, o jogo fica mudo quando a vitória acaba. O destino padrão é o trecho 0, a exploração.
	musica.set_clip_auto_advance(Trecho.VITORIA, AudioStreamInteractive.AUTO_ADVANCE_ENABLED)
	stream = musica
	play()

# Pode ser chamada em todo quadro, com o estado atual do jogo.
func ir_para(trecho: Trecho) -> void:
	var controle := get_stream_playback() as AudioStreamPlaybackInteractive
	if trecho == destino or trecho == controle.get_current_clip_index(): # pedir o trecho que já toca emudece a música
		return
	destino = Trecho.EXPLORACAO if trecho == Trecho.VITORIA else trecho
	controle.switch_to_clip(trecho)

func ajustar_tensao(tensao: float) -> void: # 0 a 1
	camadas.set_sync_stream_volume(1, linear_to_db(tensao))
```

No jogo, chame `montar()` uma vez, com os quatro arquivos já importados. Em todo quadro, chame `ajustar_tensao()` e `ir_para()` com o estado atual. Peça `Trecho.VITORIA` uma vez só: a exploração volta sem outro pedido.

O teste grava o que sai do barramento e mede quando cada trecho é ouvido, com compassos de 1 s:

| Pedido | Arquivo | Ouvido em |
|---|---|---|
| combate, em 0,74 s | OGG com BPM | 0,99 s: no compasso |
| combate, em 0,46 s | WAV | 0,47 s: no meio do compasso |
| volta da vitória, que dura 0,50 s | WAV | 0,49 s depois de ela começar |

Na troca, o trecho anterior some em uma batida. Com tensão 0,5, a camada de perigo toca 6 dB abaixo do volume cheio; com 0, ela some.

### Navegador (não executado aqui)

Inicie todos os `AudioBufferSourceNode` com o mesmo `start(t0)`, cada um com o próprio `GainNode`. Mude com `gain.setTargetAtTime(valor, ctx.currentTime, 0.3)`. Para trocar no compasso: `t0 + Math.ceil((agora - t0) / compasso) * compasso`.

Em projeto grande com equipe de som, FMOD ou Wwise fazem isso com editor próprio; confira as licenças.

## Verifique

- Grave a saída e meça: o combate entra em um múltiplo do compasso, e a música volta depois da vitória.
- Entre e saia do combate 10 vezes em 1 minuto. A música não pode virar sirene.
- Ouça cada emenda isolada, com fone.
- Deixe tocando 15 minutos enquanto faz outra coisa. Irritou?
- Pause o jogo: a música abafa ou para, e volta no ponto certo.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs adaptive-music`.

## Armadilhas

- **Iniciar a camada na hora em que ela entra:** sai fora do tempo. Todas tocam desde o começo.
- **WAV em trilha com troca no compasso:** corta na hora no Godot. Use OGG com BPM.
- **Pedir o trecho que já está tocando** emudece o `AudioStreamInteractive`. Confira `get_current_clip_index()` antes de pedir.
- **Trecho sem volta programada:** a música acaba junto com a vitória. Use `set_clip_auto_advance`.
- **MP3 em loop** ganha silêncio nas pontas: um loop de 16 s saiu do ffmpeg com 39 ms a mais. Use OGG.
- **Tensão ligada direto nos decibéis,** de −60 a 0: com 0,5, a camada fica 30 dB abaixo e ninguém a ouve. Converta com `linear_to_db()`.
- **Duas músicas somadas** em transição longa brigam se os tons forem diferentes.

## Skills vizinhas

`sound-mix` abre espaço para os efeitos. `enemy-ai` informa quantos estão alertas. `audio-synthesis` cria os arquivos de teste, em WAV: converta para OGG.
