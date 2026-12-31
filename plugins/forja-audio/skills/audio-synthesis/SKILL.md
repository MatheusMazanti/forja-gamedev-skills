---
name: audio-synthesis
description: Cria som por código, sem banco de sons, para efeitos, música em loop e som contínuo de motor, pneu, vento e água. Use quando o jogo está mudo, faltam efeitos de pulo, moeda, tiro ou explosão, o áudio pesa no build, ou quando pedirem "som por código", "som de motor", "chiptune", "sfx" ou "Web Audio".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: script, demo, godot
---

# Audio synthesis

Som é uma lista de números, e uma função pode calculá-la. Para efeito curto, estilo retrô, corda dedilhada e som de motor, a síntese dá som próprio, sem licença e sem download. O limite é claro: voz, instrumento de sopro ou de arco e ambiente realista pedem gravação.

## Quando usar

- Protótipo mudo. Som provisório já muda a avaliação do jogo.
- Estética arcade, pixel art, ficção científica, interface.
- Build web em que o áudio é a maior fatia.
- Corrida, voo e barco: motor, pneu, vento e água mudam a cada quadro, e nenhuma gravação solta acompanha.

**Não é esta skill:** a música precisa reagir ao jogo (`adaptive-music`); os sons existem, mas brigam entre si (`sound-mix`).

## Peça assim

> Gere os efeitos **[pulo, pouso, moeda, tiro, dano, explosão]** e um loop de 8 compassos em **[lá menor, 132 BPM]** com `scripts/gerar_som.py`. Faça **[4]** variações dos que tocam em sequência: os sem nota em outra altura, e os com nota (moeda) subindo a escala da música. Mesmo volume médio em todos, com pico de até −2 dB, sem estalo no início, no fim ou na emenda do loop. Ligue cada som ao evento do jogo. Diga o tamanho total.

Para corrida, voo ou barco:

> Dê som contínuo a **[carro]**: motor de **[4]** cilindros com **[5]** marchas, que segue a velocidade e o gás, mais pneu, vento e água. A altura do motor é giro ÷ 60 × cilindros ÷ 2. Nada pode estalar quando o gás ou a marcha muda, nem tocar na pausa. Prove gravando a saída e medindo a altura.

## Como fazer

1. **Escolha pela função:** o som confirma, avisa ou recompensa. Subida de tom soa positiva; descida soa negativa.
2. **Monte em camadas.** Impacto convincente é ataque (ruído curto e agudo), corpo (tom médio) e peso (grave que desce).
3. **Use envelope sempre.** Começar ou parar fora de zero estala.
4. **Acumule a fase** ao deslizar a frequência: some `f/taxa` a cada amostra. Com `sin(2πf(t)·t)`, um tom que deveria ir de 200 a 800 Hz em 1 s termina em 1900 Hz.
5. **Varie a cada disparo,** porque repetição idêntica irrita em segundos. O jeito depende do som:
   - **sem nota** (passo, tiro, impacto, pulo que desliza): sorteie a altura, até 5% para cada lado;
   - **com nota** (moeda, acerto, combo): não sorteie. 5% são 0,84 semitom, e por cima da música soa desafinado. Suba um degrau da escala da música a cada disparo seguido, e recomece depois de uma pausa.
6. **Feche o loop:** a cauda das últimas notas soa por cima do começo. Toque duas voltas e repita só a segunda.
7. **O que nunca para é um laço só, sempre tocando.** Motor, vento e água não disparam: o jogo leva a altura e o volume de cada um até o valor do quadro, em uns 0,1 s. No navegador, ligar, parar ou trocar o volume de uma vez estala. Contas e código em [references/som-continuo.md](references/som-continuo.md).
8. **Comprima para entregar.** WAV é formato de trabalho. No jogo, use OGG ou M4A para música e WAV curto para efeito. No navegador, OGG não abre em iPhone antes do iOS 18.4. No Godot, a música que troca no compasso precisa ser OGG com BPM (`adaptive-music`).

## O que abrir

| O projeto | Leia |
|---|---|
| Godot | *No Godot*, no fim desta página, e [references/godot.md](references/godot.md). Pule a parte de Web Audio |
| navegador | *Web Audio em tempo real* |
| qualquer engine, com arquivo de som | *Script* |
| motor, pneu, vento ou água, em qualquer um dos dois | [references/som-continuo.md](references/som-continuo.md) |

## Script

```bash
python3 scripts/gerar_som.py --lista
python3 scripts/gerar_som.py pulo pouso moeda tiro --variacoes 4 -o sons/
python3 scripts/gerar_som.py moeda --variacoes 6 -o sons/                 # moeda_1 a moeda_6 sobem a escala
python3 scripts/gerar_som.py viola --variacoes 5 -o sons/                 # corda dedilhada: também sobe a escala
python3 scripts/gerar_som.py musica --bpm 132 --semente 7 -o sons/        # lá menor, com a cauda já dobrada para o começo
```

`--variacoes 4` grava quatro alturas, de −5% a +5%, em passos de 3,3%. No `passo`, que é só ruído, muda o timbre. `moeda`, `powerup` e `viola` têm nota: cada variação sobe pela escala da música. `--tom 3` passa os quatro, com a música, de lá menor para dó menor (3 semitons acima); para uma música em tom maior, conte a partir de dó. O script iguala o **volume médio** em −18 dB, e o pico de −2 dB é só o teto: com o mesmo pico, a moeda (onda quadrada) fica 7 dB acima do pouso (ruído). O teto segura dois sons abaixo do alvo: a música, de 0,6 a 2,7 dB, com as lentas mais longe, e o `passo`, até 3,4 dB (medido em 42 músicas de 60 a 180 BPM e em 200 passos). Uma `viola` em cada dez também fica abaixo, de 1,4 a 4,1 dB (200 violas): troque a `--semente`. Compense no volume do grupo.

Medido: `pulo.wav` tem 19 KB, `explosao.wav` tem 112 KB, e a música de 14,5 s tem 1,2 MB. O gerador, sem o autoteste, tem 11 KB. Por isso, no navegador, vale levar a receita e não o arquivo.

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

Ao vivo, o navegador só libera o som depois de um gesto. Conferido no Chromium 159 em 30/12/2026, com o bloqueio ligado: o contexto fica em `suspended` até o primeiro clique, tecla ou dedo que se levanta. Só com `pointerdown`, quem joga no teclado fica sem som (bloco não executado na demo, que renderiza sem alto-falante):

```js
const ctx = new AudioContext(); // um só para o jogo inteiro
for (const gesto of ['pointerup', 'keydown']) addEventListener(gesto, () => pausado || ctx.resume()); // em todo gesto: religa também o que a aba escondida parou. pausado é do seu jogo
```

Se a pausa do jogo usa `ctx.suspend()`, é o `pausado` que impede o primeiro clique no menu de trazer a música de volta. Depois, `pulo(ctx)` toca na hora. Se o jogo tem um `GainNode` com o volume dos efeitos, passe-o em `destino`.

### Efeito com nota, no tom da música (testado em `demo/demo.js`)

```js demo/musical.js#altura
/** Som SEM nota (passo, tiro, impacto, pulo que desliza): sorteie até 5% para cada lado, a cada disparo. */
export const sortear = (sorteio = Math.random, folga = 0.05) => 1 - folga + 2 * folga * sorteio();

/** Som COM nota (moeda, acerto, combo): cada disparo seguido sobe um degrau da escala da música; depois de `pausa` segundos, recomeça.
 *  tonica: nota MIDI do tom da música (81 é lá, 84 é dó). escala: pentatônica menor; se a música é em tom maior, [0, 2, 4, 7, 9]. Devolve hertz. */
export function criarEscada({ tonica = 81, escala = [0, 3, 5, 7, 10], degraus = 8, pausa = 1.1 } = {}) {
  let i = 0, ultimo = -Infinity;
  return (agora) => {
    i = agora - ultimo < pausa ? Math.min(i + 1, degraus - 1) : 0;
    ultimo = agora;
    return 440 * 2 ** ((tonica + escala[i % escala.length] + 12 * Math.floor(i / escala.length) - 69) / 12);
  };
}
```

```js demo/musical.js#nota
/** Uma nota. A queda para em 4% do volume, e só então vai a zero: começar ou parar fora de zero estala. */
export function nota(ctx, destino, { hz, quando = ctx.currentTime, dura = 0.3, volume = 0.2, onda = 'triangle' }) {
  const osc = new OscillatorNode(ctx, { type: onda, frequency: hz }), g = new GainNode(ctx, { gain: 0 });
  g.gain.setValueAtTime(0, quando);
  g.gain.linearRampToValueAtTime(volume, quando + 0.005);
  g.gain.exponentialRampToValueAtTime(volume * 0.04, quando + dura - 0.01);
  g.gain.linearRampToValueAtTime(0, quando + dura);
  osc.connect(g).connect(destino);
  osc.start(quando); osc.stop(quando + dura);
}
/** Moeda: a nota da escada e, em seguida, a quarta acima, que também cai no tom. */
export function moeda(ctx, destino, hz, quando = ctx.currentTime) {
  nota(ctx, destino, { hz, quando, dura: 0.08, volume: 0.15, onda: 'square' });
  nota(ctx, destino, { hz: hz * 2 ** (5 / 12), quando: quando + 0.07, volume: 0.15, onda: 'square' });
}
```

Crie a escada uma vez, `const subir = criarEscada({ tonica: 81 })`, e no evento chame `moeda(ctx, efeitos, subir(ctx.currentTime))`. Na demo, a moeda sorteada cai a até 0,8 semitom da nota mais próxima, e a da escada, em cima dela.

### Corda dedilhada: viola, harpa, baixo (testado em `demo/demo.js`)

As ondas acima soam a videogame antigo. A corda sai de uma conta tão curta quanto (Karplus-Strong), e muda o jogo de época:

```js demo/musical.js#corda
/** Corda dedilhada (Karplus-Strong), para viola, harpa e baixo: um estalo de ruído dá voltas em uma fila, e cada volta sai mais macia.
 *  Devolve um AudioBuffer, que some em `dura` segundos; a nota aguda some antes, como na viola. Calcule ao carregar, uma por nota, e não no disparo. */
export function criarCorda(ctx, hz, { dura = 1.2, sorteio = Math.random } = {}) {
  const taxa = ctx.sampleRate, som = ctx.createBuffer(1, Math.round(dura * taxa), taxa), s = som.getChannelData(0);
  const volta = taxa / hz - 0.5, n = Math.floor(volta), resto = volta - n; // a média de duas amostras atrasa meia; sem o resto, nota aguda desafina
  const perda = 0.001 ** (1 / (hz * dura));
  let media = 0;
  for (let i = 2; i < n + 2; i++) media += (s[i] = sorteio() * 2 - 1) / n;
  for (let i = 2; i < n + 2; i++) s[i] -= media; // a média do sorteio não sai da fila: vira um degrau que ninguém ouve, e come o volume da nota
  for (let i = n + 2; i < s.length; i++) s[i] = perda * 0.5 * ((1 - resto) * s[i - n] + s[i - n - 1] + resto * s[i - n - 2]);
  for (let i = 0; i < s.length; i++) s[i] *= Math.min(1, i / 40, (s.length - 1 - i) / 400); // as pontas em zero, para não estalar
  return som;
}
```

Toque com `new AudioBufferSourceNode(ctx, { buffer })`. Para a viola caipira, some uma segunda corda uma oitava acima, 0,3% fora do tom, 12 ms depois e com metade do volume. Medido de 110 a 1318 Hz: erra menos de 1 centésimo de semitom. Sem a parte quebrada da volta (`resto`), o lá de 880 Hz sairia 21 centésimos acima. Com `dura` 1,2, a corda cai 60 dB em 1,05 s no lá de 110 Hz, em 0,96 s no de 440 e em 0,54 s no mi de 1318.

### Música em laço, sem estalo na emenda (testado em `demo/demo.js`)

```js demo/musical.js#laco
/** Música em laço, sem emenda: grava duas voltas e repete só a segunda, que já nasce com a cauda da primeira por cima do começo.
 *  tocar(ctx, destino, t0) agenda UMA volta a partir de t0. volta: segundos, em compassos inteiros. Depois: laco.start(). */
export async function criarLaco(ctx, destino, volta, tocar) {
  const taxa = ctx.sampleRate, n = Math.round(volta * taxa), off = new OfflineAudioContext(1, n * 2, taxa); // n inteiro: a emenda cai em cima de uma amostra
  tocar(off, off.destination, 0); tocar(off, off.destination, n / taxa);
  const laco = new AudioBufferSourceNode(ctx, { buffer: await off.startRendering(), loop: true, loopStart: n / taxa, loopEnd: 2 * n / taxa });
  laco.connect(destino);
  return laco;
}
```

A camada é uma função que agenda uma volta:

```js demo/demo.js#tema
const TEMA = [57, 64, 69, 72, 53, 60, 69, 67]; // notas MIDI, uma a cada 0,25 s: um compasso de 4 a 120 BPM
const tema = (ctx, destino, t0) => TEMA.forEach((n, i) => nota(ctx, destino, { hz: 440 * 2 ** ((n - 69) / 12), quando: t0 + i * 0.25, dura: 0.9 })); // a última passa 0,65 s do fim da volta
```

Para tocar: `const laco = await criarLaco(ctx, musica, 2, tema)` na tela de carregar, e `laco.start()`. Cortado no fim do compasso, o mesmo tema quebra a onda na emenda 127 vezes mais que o normal; com a segunda volta, sai igual à música tocada direto. Camadas que entram e saem com o jogo estão em `adaptive-music`.

### Ruído

Para ruído (tiro, explosão), preencha um `AudioBuffer` uma vez e toque com `AudioBufferSourceNode` por um filtro passa-baixa.

## No Godot (testado em `demo/teste.gd`)

| Caminho | Quando | Onde |
|---|---|---|
| Calcular ao abrir o jogo, em outra linha de execução | poucos segundos de som, sem arquivo nenhum: 10,6 s de efeitos e música ficam prontos em menos de 1 s | [references/godot.md](references/godot.md) |
| Gerar os WAV antes, com o script | músicas longas, web sem threads, ou som que outra pessoa vai trocar | acima, em *Script* |
| Laço pronto, com `pitch_scale` e volume a cada quadro | motor, vento, água | [references/som-continuo.md](references/som-continuo.md) |

Calcular ao vivo, amostra por amostra, com `AudioStreamGenerator`, é o caminho que não compensa em GDScript: a conta disputa o quadro com o jogo, e um quadro atrasado vira falha no som.

Som sem nota vai em `AudioStreamRandomizer` (`sound-mix`). A moeda sobe a escala com os arquivos de `moeda --variacoes 6`:

```gdscript demo/moeda.gd#moeda
extends AudioStreamPlayer
# Som com nota: cada disparo seguido sobe um degrau da escala, e a pausa recomeça. Som sem nota usa AudioStreamRandomizer.

@export var degraus: Array[AudioStream] # moeda_1.wav, moeda_2.wav..., de gerar_som.py moeda --variacoes 6
@export var pausa := 1.1 # segundos
var degrau := 0
var ultima := -INF

func _ready() -> void:
	stream = AudioStreamPolyphonic.new() # uma moeda não corta a cauda da anterior
	play()

func tocar(agora: float) -> void: # agora: o relógio do jogo, em segundos
	degrau = mini(degrau + 1, degraus.size() - 1) if agora - ultima < pausa else 0
	ultima = agora
	(get_stream_playback() as AudioStreamPlaybackPolyphonic).play_stream(degraus[degrau])
```

O teste grava a saída e mede a nota de cada moeda, no meio da escada, no fim dela e depois da pausa.

## Verifique

- `python3 scripts/gerar_som.py --teste` confere, em cada efeito, a altura das variações, o volume contra o do conjunto e o estalo nas pontas. Confere também a afinação, inclusive a do tom que desliza, a emenda do loop e o comando com `--variacoes`.
- Toque o mesmo efeito 10 vezes seguidas. Se irritar, faltam variações.
- Pegue 6 moedas seguidas com a música tocando: a última precisa soar no tom, como parte dela.
- Ouça em celular e em fone. Grave abaixo de 100 Hz some no celular: o impacto precisa de corpo médio.
- Feche os olhos e identifique cada evento.
- Som contínuo: bata o gás dez vezes seguidas e troque de aba com o motor ligado. Não pode estalar, nem ficar preso em uma nota.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs audio-synthesis`, `node bancada/visual.mjs audio-synthesis` e `node bancada/godot.mjs audio-synthesis`.

## Armadilhas

- **Igualar sons pelo pico** deixa a onda quadrada furando a mixagem: ela tem de 5 a 7 dB a mais de volume médio que os outros efeitos. O script já compensa; na síntese em tempo real, baixe o `volume` dela.
- **Altura sorteada em som com nota:** a moeda desafina da música, e parece que a música é que está errada. Ande pela escala.
- **`Math.random()` em ruído a cada disparo** cria lixo na memória. Reaproveite o buffer.
- **Laço de WAV montado no Godot com `loop_end` igual ao número de amostras** faz um tic a cada volta, mesmo com a onda fechada. Escreva uma amostra a mais, igual à primeira ([references/godot.md](references/godot.md)).
- **Música gerada enjoa** depois de alguns minutos. Trate como provisória ou como base para um compositor.

## Skills vizinhas

`sound-mix` equilibra volumes e diz se o jogo inteiro está baixo. `adaptive-music` faz a trilha reagir. `vehicle-handling` dá a velocidade e a derrapagem que o motor e o pneu seguem. `game-feel` diz em que quadro o som dispara.
