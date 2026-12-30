# Adaptive music no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: grava a saída do barramento e mede quando cada trecho é ouvido, com OGG e com WAV, o volume das camadas, a cauda na emenda do loop, a volta da vitória e a importação. Também entra e sai do combate quatro vezes: a música só volta à exploração uma vez.

## Trilha em um nó só (testado em `demo/teste.gd`)

A troca no compasso depende do BPM do arquivo, e `AudioStreamWAV` não tem BPM. Com WAV, a mesma regra corta a música na hora, sem erro nem aviso. Converta e informe o andamento:

```bash
# exploracao.wav: 4 compassos a 120 BPM (8 s) e a cauda. O OGG sai com duas voltas: a segunda já tem a cauda da primeira por cima do começo.
ffmpeg -i exploracao.wav -filter_complex "[0]asplit[a][b];[b]adelay=8000:all=1[c];[a][c]amix=inputs=2:normalize=0:duration=longest" -c:a libvorbis -q:a 4 exploracao.ogg
```

No editor, abra o OGG em *Import → Advanced* e preencha BPM, Beat Count, Bar Beats e o ponto de volta do loop. Sem o editor, rode `godot --headless --import`, mude estas linhas de `exploracao.ogg.import` e rode de novo:

```ini demo/importar.ini#import
loop=true
bpm=120
beat_count=32
loop_offset=8.0
```

`beat_count` diz em que batida o loop recomeça: 32 batidas são as duas voltas de 4 compassos. `loop_offset` diz para onde ele volta, em segundos: o começo da segunda volta. O loop em `beat_count` corta o que ainda soava: no teste, com uma volta só, a última nota some na emenda; com a segunda volta, ela atravessa. Sem `beat_count`, o loop só volta no fim do arquivo, com a cauda como silêncio. Se a música não tem cauda, ou se ela já foi dobrada para o começo (é o que `gerar_som.py`, de `audio-synthesis`, faz), use uma volta, `beat_count=16` e nada de `loop_offset`. `bar_beats` já vem em 4; mude se a música for em 3.

O nó abaixo é a trilha inteira. Ele fica em [demo/trilha.gd](../demo/trilha.gd).

```gdscript demo/trilha.gd#trilha
extends AudioStreamPlayer
# Trilha adaptativa: camadas que entram com a tensão, combate no compasso e vitória que devolve a música.

enum Trecho { EXPLORACAO, COMBATE, VITORIA }

var camadas := AudioStreamSynchronized.new()
var destino := Trecho.EXPLORACAO
var pedido := Trecho.EXPLORACAO
var calma := 6.0 # segundos seguidos sem perigo antes de a música voltar à exploração
var sem_perigo := 0.0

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
	pedido = Trecho.EXPLORACAO if trecho == Trecho.VITORIA else trecho
	if trecho != Trecho.EXPLORACAO:
		sem_perigo = 0.0
	elif destino == Trecho.COMBATE and sem_perigo < calma: # sem esta espera, entrar e sair do combate vira sirene
		return
	var controle := get_stream_playback() as AudioStreamPlaybackInteractive
	if trecho == destino or trecho == controle.get_current_clip_index(): # pedir o trecho que já toca emudece a música
		return
	destino = Trecho.EXPLORACAO if trecho == Trecho.VITORIA else trecho
	controle.switch_to_clip(trecho)

func _process(delta: float) -> void:
	sem_perigo += delta
	if stream:
		ir_para(pedido) # a volta que ficou esperando a calma

func ajustar_tensao(tensao: float) -> void: # 0 a 1
	camadas.set_sync_stream_volume(1, linear_to_db(tensao))
```

No jogo, chame `montar()` uma vez, com os quatro arquivos já importados. Em todo quadro, chame `ajustar_tensao()` e `ir_para()` com o estado atual. A volta à exploração espera 6 s seguidos sem perigo (`calma`), senão entrar e sair do combate vira sirene. Suavize a tensão antes de passá-la: 1 s para subir, 6 s para descer. Peça `Trecho.VITORIA` uma vez só: a exploração volta sem outro pedido.

O teste grava o que sai do barramento e mede quando cada trecho é ouvido, com compassos de 1 s:

| Pedido | Arquivo | Ouvido em |
|---|---|---|
| combate, em 0,74 s | OGG com BPM | 0,99 s: no compasso |
| combate, em 0,46 s | WAV | 0,47 s: no meio do compasso |
| volta da vitória, que dura 0,50 s | WAV | 0,49 s depois de ela começar |

Na troca, o trecho anterior some em uma batida. Com tensão 0,5, a camada de perigo toca 6 dB abaixo do volume cheio; com 0, ela some.

## Duas camadas que se revezam (testado em `demo/teste.gd`)

Para dia e noite, ou dois instrumentos no mesmo papel. Ande com `x` de 0 a 1 em cerca de uma batida:

```gdscript demo/trilha.gd#revezar
# Duas camadas que se revezam, como dia e noite: x anda de 0 (só a que sai) a 1 (só a que entra).
static func revezar(musica: AudioStreamSynchronized, sai: int, entra: int, x: float) -> void:
	musica.set_sync_stream_volume(sai, linear_to_db(cos(x * PI / 2.0))) # com 1 - x e x, a música cairia 3 dB no meio
	musica.set_sync_stream_volume(entra, linear_to_db(sin(x * PI / 2.0)))
```

O volume geral varia 0,0 dB. As duas camadas precisam do mesmo volume médio no arquivo.

## Só no Godot

- **WAV em trilha com troca no compasso:** corta na hora, sem aviso da engine. Use OGG com BPM.
- **Pedir o trecho que já está tocando** emudece o `AudioStreamInteractive`. Confira `get_current_clip_index()` antes de pedir.
- **Trecho sem volta programada:** a música acaba junto com a vitória. Use `set_clip_auto_advance`.
