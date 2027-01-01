---
name: sound-mix
description: Equilibra música, efeitos, voz e ambiente, com grupos, prioridade, abafamento automático e medição dos arquivos e do jogo inteiro. Use quando tudo soa embolado ou baixo, um efeito fura o ouvido, a voz some, há estalos, ou quando pedirem "mixagem", "volume", "LUFS", "ducking" ou "som espacial".
metadata:
  forja-origem: complementar
  forja-verificacao: script, godot, demo
---

# Sound mix

Mixar é decidir o que o jogador não ouve. Em uma luta com 30 sons, ele precisa de três: o ataque que vem, o próprio acerto e o aviso de vida baixa. O resto é ambiente. A maior parte do embolado se resolve com grupos e limite de repetição.

## Quando usar

- Os sons existem e brigam entre si.
- O jogo inteiro sai baixo ou alto perto dos outros.
- Antes de gravar trailer e antes de publicar.

**Não é esta skill:** criar os sons (`audio-synthesis`); fazer a trilha reagir (`adaptive-music`).

## Peça assim

> Monte a mixagem de **[jogo]**: grupos Música, Efeitos, Voz, Interface e Ambiente, com volume para o jogador em cada um. Rode `scripts/volume.py` nos arquivos e corrija os que fogem mais de 6 dB. Voz abaixa a música em **[8 dB]**. No máximo **[3]** cópias do mesmo efeito ao mesmo tempo. Prioridade: perigo, ação do jogador, resto. No fim, grave uma partida e leve o jogo inteiro a **[−18 LUFS]**, com o ganho antes do limitador.

## Como fazer

1. **Meça os arquivos:**

```bash
python3 scripts/volume.py sons/*.wav musica/*.ogg
```

O script mostra pico, volume médio dos trechos com som, silêncio no começo e estalo nas pontas. Lê WAV de 8 a 32 bits sozinho; OGG, MP3 e M4A precisam do `ffmpeg` instalado. O que ele não consegue ler aparece como `PULADO`, e o resto do lote é medido. Compare arquivos do mesmo tipo entre si: um impacto e uma música não precisam ter o mesmo número.

2. **Crie grupos** com volume independente e um limitador no final.
3. **Ponto de partida:** voz em 0 dB, efeitos do jogador em −6, demais efeitos em −9, música em −12 a −16, ambiente em −18.
4. **Limite cópias.** Dez moedas espalhadas em 0,1 s somam cerca de 10 dB de volume e 14 dB de pico (mediana de 300 rajadas sorteadas, com a moeda de `audio-synthesis`). No mesmo quadro, somam 20 dB. Toque até 3.
5. **Varie:** 3 a 5 gravações, volume de ±2 dB e altura de ±5%. Som com nota (moeda, acerto) não sorteia altura: sobe a escala da música (`audio-synthesis`).
6. **Abafe por necessidade:** voz abaixa música; explosão abaixa tudo por 0,3 s.
7. **Espalhe no espaço.** Volume cheio até uns 2 m, silêncio na distância em que deixa de importar. Interface e voz de narrador não são espaciais.
8. **Divida as frequências:** se o grave da música cobre o da explosão, corte a música abaixo de 100 Hz.
9. **Leve o jogo inteiro ao volume alvo,** por último, com um ganho só, antes do limitador (seção abaixo).

## O volume do jogo inteiro

Os passos acima acertam um som contra o outro. O total é outra conta: com os arquivos de `audio-synthesis`, os grupos do passo 3 e um efeito a cada 0,7 s, o jogo sai a **−26 LUFS** (medido): 8 dB mais baixo do que se usa no celular. LUFS é o volume médio como o ouvido percebe, sem contar o silêncio.

1. **Grave uma partida comum,** com menu, ação e calmaria: uns minutos já orientam. O gravador para Godot e para navegador está em [references/volume-do-jogo.md](references/volume-do-jogo.md).
2. **Meça:** `python3 scripts/volume.py --jogo partida.wav --alvo -18` responde, por exemplo, `-26.2 LUFS, pico -9.7 dB. Alvo -18: suba 8.2 dB, antes do limitador`.
3. **Suba essa diferença antes do limitador:** `Mixagem.volume_do_jogo(8.2)` no Godot, `criarMixagem(ctx, { ganho: 8.2 })` no navegador. O volume do barramento Master vem depois do limitador e distorce.
4. **Grave e meça de novo.** Se mais de 6 dB do pico ficam no limitador, há um som furando: baixe esse som, e não o jogo.

| Onde se joga | Alvo de partida, com pico até −1 dB |
|---|---|
| Console na TV | −24 LUFS, ±2 |
| Portátil e celular | −18 LUFS, ±2; no celular também se vê −16 |
| Computador e navegador | −18 LUFS: ninguém exige um número, e a pessoa alterna o jogo com vídeo e música |

A origem de cada número está na referência. São conselho, e não medida: confira o manual do console em que você vai publicar.

## Código

### Godot 4.8 (testado em `demo/teste.gd`)

Um nó só, em `demo/mixagem.gd`, cria os grupos, abaixa a música durante a fala e limita as cópias. Registre o arquivo como autoload, com o nome `Mixagem`, em *Project Settings → Globals → Autoload*: assim a fala e os efeitos atravessam a troca de cena. De qualquer script, use `Mixagem.falar(fala)` e `Mixagem.efeito(moeda)`. Os tocadores de música usam `bus = &"Musica"`.

O limite vale por recurso de som. Junte as gravações do mesmo efeito em um `AudioStreamRandomizer` salvo como `.tres`, que sorteia uma por vez e também varia altura (*Random Pitch Semitones* 0,84, ou ±5%) e volume (*Random Volume Offset dB* 2). Passar os arquivos soltos cria um limite para cada um, e dez moedas com quatro gravações voltam a somar 20 dB.

`await Mixagem.parar_tudo()` vem antes de `get_tree().quit()`: sair com som tocando acusa `ObjectDB instances were leaked at exit`, e só `stop()`, ou o som mudo ou pausado, continua acusando. O servidor de som leva até 0,1 s para soltar o que tocava, e a função espera 0,2 (medido, com os três tipos de tocador).

O teste grava o que sai do Master: cada grupo sai no volume pedido, a música cai 8,0 dB na fala, dez disparos somam 9,5 dB, o mesmo que três cópias, e o pico não passa de 0 dB. Um quarto disparo é ouvido na hora, no lugar da cópia mais antiga. Se o projeto já tem barramentos no painel *Audio*, use os nomes deles e tire o laço do `_ready()`.

```gdscript demo/mixagem.gd#mixagem
extends Node
# Grupos de som com volume próprio, voz que abaixa a música e limite de cópias por efeito.

const GRUPOS := { &"Voz": 0.0, &"Efeitos": -6.0, &"Interface": -9.0, &"Musica": -14.0, &"Ambiente": -18.0 }
const ABAFAR_DB := -8.0
const COPIAS := 3

static var abafador: AudioEffectAmplify # um só no jogo, e separado do volume do grupo, que é do jogador
static var limitador: AudioEffectHardLimiter
var voz := AudioStreamPlayer.new()
var tocadores: Dictionary[AudioStream, AudioStreamPlayer] = {}
var transicao: Tween

func _ready() -> void:
	if not abafador: # os grupos são do jogo inteiro: se o nó nascer de novo, ele usa os que já existem
		abafador = AudioEffectAmplify.new()
		for grupo in GRUPOS:
			AudioServer.add_bus() # entra no fim e já manda para o Master
			AudioServer.set_bus_name(AudioServer.bus_count - 1, grupo)
			volume_do_jogador(grupo, 1.0)
		AudioServer.add_bus_effect(AudioServer.get_bus_index(&"Musica"), abafador)
		AudioServer.add_bus_effect(0, AudioEffectHardLimiter.new()) # último recurso contra distorção
		limitador = AudioServer.get_bus_effect(0, AudioServer.get_bus_effect_count(0) - 1)
	abafador.volume_db = 0.0 # a troca de cena pode ter cortado uma fala no meio
	voz.bus = &"Voz"
	voz.finished.connect(abafar.bind(0.0, 0.5))
	add_child(voz)

## Valor de 0 a 1 do menu de opções. Ligado direto nos decibéis, metade do controle ficaria muda.
func volume_do_jogador(grupo: StringName, valor: float) -> void:
	AudioServer.set_bus_volume_db(AudioServer.get_bus_index(grupo), GRUPOS[grupo] + linear_to_db(valor))

## O jogo inteiro, em dB: é a diferença que volume.py --jogo mostra. Entra antes do limitador; o volume do Master vem depois dele, e distorce.
func volume_do_jogo(db: float) -> void:
	limitador.pre_gain_db = db

## Antes de sair: `await Mixagem.parar_tudo()`, e então `get_tree().quit()`. Sair com som tocando acusa vazamento de memória.
func parar_tudo() -> void:
	for tipo: String in ["AudioStreamPlayer", "AudioStreamPlayer2D", "AudioStreamPlayer3D"]:
		for tocador in get_tree().root.find_children("*", tipo, true, false):
			tocador.call(&"stop")
	for i in 4: # em partes: se o computador trava, o servidor de som ainda precisa de até 0,1 s depois disso para soltar cada um
		await get_tree().create_timer(0.05, true, false, true).timeout

func falar(fala: AudioStream) -> void:
	voz.stream = fala
	voz.play()
	abafar(ABAFAR_DB, 0.1)

func abafar(db: float, segundos: float) -> void:
	if transicao:
		transicao.kill() # uma fala nova interrompe a volta da música
	transicao = create_tween()
	transicao.tween_property(abafador, "volume_db", db, segundos)

## Um tocador por som: passou do limite, a engine corta a cópia mais antiga.
## Efeito com várias gravações entra como um AudioStreamRandomizer, para o limite valer para todas juntas.
func efeito(som: AudioStream) -> void:
	if som not in tocadores:
		var t := AudioStreamPlayer.new()
		t.stream = som
		t.bus = &"Efeitos"
		t.max_polyphony = COPIAS
		add_child(t)
		tocadores[som] = t
	tocadores[som].play()
```

O *Compressor* em *sidechain* faz o mesmo sem código, quando a voz vem de muitos lugares. Mas a queda acompanha o volume da voz, e no 4.8 ele reduz o dobro da conta: com voz a −10 dB, limiar −15 dB e razão 4, a música caiu 7,8 dB, e não 3,75.

### Web Audio (testado em `demo/demo.js`)

A demo renderiza o mesmo trecho com e sem este código, em um `OfflineAudioContext`, e mede as trilhas. O arquivo é `demo/mixagem.js`. Crie uma mixagem só, com `const mix = criarMixagem(ctx)`, e toque com `mix.tocar(musica, 'musica')`, `mix.falar(fala)` e `mix.efeito('moeda', gravacao)`. Esses sons são `AudioBuffer`. O que toca sozinho recebe o grupo: `mix.entrada('musica')` é o `destino` da trilha de `adaptive-music`, e `mix.entrada('efeitos')`, o do motor e da moeda de `audio-synthesis`.

```js demo/mixagem.js#mixagem
const dB = (x) => 10 ** (x / 20);
export const GRUPOS = { voz: 0, efeitos: -6, interface: -9, musica: -14, ambiente: -18 };

/** Grupos de som, voz que abaixa a música e limite de cópias. Serve para AudioContext e OfflineAudioContext.
 *  ganho: o do jogo inteiro, em dB. É a diferença que volume.py --jogo mostra, e entra antes do limitador. */
export function criarMixagem(ctx, { abafar = -8, ganho = 0, copias = 3 } = {}) {
  const limitador = new GainNode(ctx, { gain: dB(ganho) }), fim = new DynamicsCompressorNode(ctx, { threshold: -3, knee: 0, ratio: 20, attack: 0.002, release: 0.1 });
  limitador.connect(fim).connect(ctx.destination);
  const grupos = {}, tocando = new Map();
  for (const [nome, volume] of Object.entries(GRUPOS)) {
    grupos[nome] = new GainNode(ctx, { gain: dB(volume) });
    grupos[nome].connect(limitador);
  }
  const abafador = new GainNode(ctx); // separado do volume do grupo, que é do jogador
  abafador.connect(grupos.musica);
  let fimDaFala = 0;

  /** O GainNode de um grupo, para ligar o que toca sozinho: a Trilha de adaptive-music, o motor e a moeda de audio-synthesis. */
  const entrada = (grupo) => grupo === 'musica' ? abafador : grupos[grupo];
  function tocar(som, grupo, quando = ctx.currentTime) {
    const fonte = new AudioBufferSourceNode(ctx, { buffer: som }), saida = new GainNode(ctx);
    fonte.connect(saida).connect(entrada(grupo));
    fonte.start(quando);
    return { fonte, saida, fim: quando + som.duration };
  }
  return {
    tocar, entrada, fim, // fim: tudo o que o jogador ouve sai dele
    volumeDoJogador(grupo, valor) { grupos[grupo].gain.value = dB(GRUPOS[grupo]) * valor; }, // de 0 a 1
    falar(fala, quando = ctx.currentTime) {
      fimDaFala = Math.max(fimDaFala, quando + fala.duration); // a música só volta quando a última voz acaba
      abafador.gain.cancelScheduledValues(quando);
      abafador.gain.setTargetAtTime(dB(abafar), quando, 0.03);
      abafador.gain.setTargetAtTime(1, fimDaFala, 0.15);
      return tocar(fala, 'voz', quando);
    },
    /** O limite vale para o nome: sorteie a gravação antes de chamar, e todas contam juntas. */
    efeito(nome, som, quando = ctx.currentTime) {
      const vivas = (tocando.get(nome) ?? []).filter((c) => c.fim > quando);
      if (vivas.length >= copias) {
        const velha = vivas.shift();
        velha.saida.gain.setTargetAtTime(0, quando, 0.005); // some em poucos ms: cortar seco estala
        velha.fonte.stop(quando + 0.05);
      }
      vivas.push(tocar(som, 'efeitos', quando));
      tocando.set(nome, vivas);
    },
  };
}
```

O `DynamicsCompressorNode` também soma ganho: com estes valores, tudo sai 1,7 dB mais alto, por igual. E ele não é um limitador exato: três sons no volume máximo, que juntos dariam 3,0, saem com pico de 1,01.

### Unity e Unreal

Não executado aqui; confirme na sua versão. **Unity:** *Audio Mixer*, com *Duck Volume*. **Unreal:** *Sound Classes*, *Submix* e *Concurrency*.

## Verifique

- Grave a saída e meça: a música cai o que você pediu durante a fala e volta depois. A `demo/antes-depois.jpg` mostra o resultado esperado.
- Jogue a cena mais cheia de olhos fechados. Você sabe quando vai apanhar?
- Ouça em caixa de celular, fone e TV.
- Nenhum arquivo começa com mais de 30 ms de silêncio: soa como atraso do botão.
- `volume.py --jogo` na gravação de uma partida diz "no alvo". Depois, abra um vídeo e volte ao jogo: a pessoa não mexe no volume do aparelho.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs sound-mix` e `node bancada/godot.mjs sound-mix`.

## Armadilhas

- **Consertar aumentando.** Baixe os outros.
- **Todos os grupos em 0 dB:** a soma distorce, mesmo com arquivos bons. A folga vem do volume dos grupos, não do arquivo.
- **Baixar a música pelo volume do grupo:** apaga a escolha que o jogador fez no menu. Abafe em um ganho separado.
- **Controle de 0 a 1 ligado direto nos decibéis:** a metade de baixo fica muda. Converta com `linear_to_db()`.
- **Na web, o Godot ignora efeito de barramento.** O som padrão da exportação (*Sample*) não roda `AudioEffect`: o limitador, `volume_do_jogo` e o abafamento da voz deixam de agir, sem aviso ([exporting_for_web.rst](https://github.com/godotengine/godot-docs/blob/master/tutorials/export/exporting_for_web.rst), aberta em 30/12/2026; não executado aqui). Mude *Audio → General → Default Playback Type.web* para *Stream*.
- **Som importante só em um ouvido.** Ofereça opção mono.

## Skills vizinhas

`adaptive-music` recebe o abafamento. `game-feel` escolhe os sons de impacto. `accessibility` pede volumes separados e legendas.
