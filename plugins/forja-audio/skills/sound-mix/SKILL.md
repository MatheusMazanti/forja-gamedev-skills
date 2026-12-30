---
name: sound-mix
description: Equilibra música, efeitos, voz e ambiente para o jogador ouvir o que importa, com grupos, prioridade, abafamento automático e medição dos arquivos. Use quando tudo soa alto e embolado, um efeito fura o ouvido, a voz some, há estalos, ou quando pedirem "mixagem", "volume", "ducking" ou "som espacial".
metadata:
  forja-origem: complementar
  forja-verificacao: script, godot, demo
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

## Código

### Godot 4.8 (testado em `demo/teste.gd`)

Um nó só, em `demo/mixagem.gd`, cria os grupos, abaixa a música durante a fala e limita as cópias. Registre o arquivo como autoload, com o nome `Mixagem`, em *Project Settings → Globals → Autoload*: assim a fala e os efeitos atravessam a troca de cena. De qualquer script, use `Mixagem.falar(fala)` e `Mixagem.efeito(moeda)`. Os tocadores de música usam `bus = &"Musica"`.

O limite vale por recurso de som. Junte as gravações do mesmo efeito em um `AudioStreamRandomizer` salvo como `.tres`, que sorteia uma por vez e também varia altura (*Random Pitch Semitones* 0,84, ou ±5%) e volume (*Random Volume Offset dB* 2). Passar os arquivos soltos cria um limite para cada um, e dez moedas com quatro gravações voltam a somar 20 dB.

O teste grava o que sai do Master: cada grupo sai no volume pedido, a música cai 8,0 dB na fala, dez disparos somam 9,5 dB, o mesmo que três cópias, e o pico não passa de 0 dB. Um quarto disparo é ouvido na hora, no lugar da cópia mais antiga. Se o projeto já tem barramentos no painel *Audio*, use os nomes deles e tire o laço do `_ready()`.

```gdscript demo/mixagem.gd#mixagem
extends Node
# Grupos de som com volume próprio, voz que abaixa a música e limite de cópias por efeito.

const GRUPOS := { &"Voz": 0.0, &"Efeitos": -6.0, &"Interface": -9.0, &"Musica": -14.0, &"Ambiente": -18.0 }
const ABAFAR_DB := -8.0
const COPIAS := 3

static var abafador: AudioEffectAmplify # um só no jogo, e separado do volume do grupo, que é do jogador
var voz := AudioStreamPlayer.new()
var tocadores := {}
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
	abafador.volume_db = 0.0 # a troca de cena pode ter cortado uma fala no meio
	voz.bus = &"Voz"
	voz.finished.connect(abafar.bind(0.0, 0.5))
	add_child(voz)

## Valor de 0 a 1 do menu de opções. Ligado direto nos decibéis, metade do controle ficaria muda.
func volume_do_jogador(grupo: StringName, valor: float) -> void:
	AudioServer.set_bus_volume_db(AudioServer.get_bus_index(grupo), GRUPOS[grupo] + linear_to_db(valor))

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

A demo renderiza o mesmo trecho com e sem este código, em um `OfflineAudioContext`, e mede as trilhas. O arquivo é `demo/mixagem.js`. Crie uma mixagem só, com `const mix = criarMixagem(ctx)`, e toque com `mix.tocar(musica, 'musica')`, `mix.falar(fala)` e `mix.efeito('moeda', gravacao)`. Todos os sons são `AudioBuffer`.

```js demo/mixagem.js#mixagem
const dB = (x) => 10 ** (x / 20);
export const GRUPOS = { voz: 0, efeitos: -6, interface: -9, musica: -14, ambiente: -18 };

/** Grupos de som, voz que abaixa a música e limite de cópias. Serve para AudioContext e OfflineAudioContext. */
export function criarMixagem(ctx, { abafar = -8, copias = 3 } = {}) {
  const limitador = new DynamicsCompressorNode(ctx, { threshold: -3, knee: 0, ratio: 20, attack: 0.002, release: 0.1 });
  limitador.connect(ctx.destination);
  const grupos = {}, tocando = new Map();
  for (const [nome, volume] of Object.entries(GRUPOS)) {
    grupos[nome] = new GainNode(ctx, { gain: dB(volume) });
    grupos[nome].connect(limitador);
  }
  const abafador = new GainNode(ctx); // separado do volume do grupo, que é do jogador
  abafador.connect(grupos.musica);
  let fimDaFala = 0;

  function tocar(som, grupo, quando = ctx.currentTime) {
    const fonte = new AudioBufferSourceNode(ctx, { buffer: som }), saida = new GainNode(ctx);
    fonte.connect(saida).connect(grupo === 'musica' ? abafador : grupos[grupo]);
    fonte.start(quando);
    return { fonte, saida, fim: quando + som.duration };
  }
  return {
    tocar,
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
- Compare o volume geral com o de um jogo comercial do mesmo gênero.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs sound-mix` e `node bancada/godot.mjs sound-mix`.

## Armadilhas

- **Consertar aumentando.** Baixe os outros.
- **Todos os grupos em 0 dB:** a soma distorce, mesmo com arquivos bons. A folga vem do volume dos grupos, não do arquivo.
- **Baixar a música pelo volume do grupo:** apaga a escolha que o jogador fez no menu. Abafe em um ganho separado.
- **Controle de 0 a 1 ligado direto nos decibéis:** a metade de baixo fica muda. Converta com `linear_to_db()`.
- **Som importante só em um ouvido.** Ofereça opção mono.

## Skills vizinhas

`adaptive-music` recebe o abafamento. `game-feel` escolhe os sons de impacto. `accessibility` pede volumes separados e legendas.
