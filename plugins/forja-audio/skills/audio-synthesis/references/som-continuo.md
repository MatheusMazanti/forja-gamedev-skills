# Som contínuo: motor com marchas, pneu, vento e água

**Prova:** executado no navegador, em `demo/demo.js`, e no Godot 4.8, em `demo/teste.gd`. Os dois dirigem um carro, gravam a saída e medem a altura, o volume e os estalos. Ninguém julgou o timbre de ouvido.

Estes sons não disparam: tocam o tempo todo, e o jogo muda a altura e o volume a cada quadro.

![Altura e volume do motor, com e sem marchas](../demo/motor.jpg)

## A conta

```text
giro (rpm)       = giro de troca × velocidade ÷ velocidade em que a marcha chega nele
altura (Hz)      = giro ÷ 60 × cilindros ÷ 2        motor de 4 tempos; no de 2 tempos, sem o ÷ 2
sobe a marcha    quando o giro passa de 6200; a altura cai para a razão entre os dois tetos (14 ÷ 25 = 56%)
desce a marcha   quando o giro cai abaixo de 3000
```

- **Um carro de 4 cilindros vai de 30 Hz, em marcha lenta, a 207 Hz na troca.** O celular mal toca isso. Quem se ouve são os harmônicos: por isso a onda é serra, com distorção.
- **O giro de descer fica abaixo do giro em que a marcha de cima começa** (3000 contra 3472). Com os dois iguais, o carro parado na velocidade da troca fica trocando sem parar.
- **Na troca, a força some por 0,15 s.** É o que faz a marcha ser ouvida, junto com a queda da altura.
- **O gás muda o timbre, além do volume.** Solto, o motor fica 7 dB abaixo e abafado. Só com volume, parece um motor longe.
- **Nada salta.** Todo valor chega em uns 0,1 s. No navegador, bater o gás com o volume trocado de uma vez quebra a onda 16 vezes mais que o motor em gás cheio; levado até o valor, nada aparece. O Godot já suaviza o volume sozinho (medido: 1,1 vez), e ali o 0,1 s serve para a altura escorregar em vez de pular.

## Valores de partida

Velocidade `v` em metros por segundo; de ré ou rodando de costas, ela vem negativa, e o código usa o tamanho dela. Jogo em pixels: passe `v / vMaxima * 58`, e os números abaixo valem.

| Som | De onde sai | Altura | Volume |
|---|---|---|---|
| Motor de carro | serra com distorção | giro ÷ 60 × cilindros ÷ 2 | 45% solto, 100% com gás, 30% na troca |
| Moto de 1 cilindro | igual, `cilindros: 1` | giro ÷ 120 | igual |
| Barco a motor, avião a hélice | igual, uma marcha só: `tetos: [velocidade máxima]` | no avião, giro ÷ 60 × pás | igual |
| Carro elétrico | um seno só, sem distorção | proporcional à velocidade | baixo, sobe com o gás |
| Pneu derrapando | ruído em faixa estreita, Q 6 | 850 + 10·v + 250·derrapa Hz | derrapa × min(1, v ÷ 10) |
| Vento | ruído em faixa larga, Q 0,6 | 300 + 9·v Hz | (v ÷ 60)² |
| Água na pista, casco na água | ruído só acima de 2600 Hz | fixa | molhado × min(1, v ÷ 25) |
| Terra, cascalho | ruído só abaixo de 260 Hz | fixa | min(1, v ÷ 15) |

São pontos de partida, tirados de um jogo de exemplo da Forja; as linhas de barco, avião, elétrico e terra não têm teste. `derrapa` vai de 0 a 1 e sai do ângulo da traseira (`vehicle-handling`): `(|deriva| − 15°) ÷ 15°`, preso entre 0 e 1. No navegador, sozinho e com gás cheio, o motor sai a −23 LUFS em mono, o mesmo de um efeito de `gerar_som.py`. Ele nunca para: se cansar, baixe o motor antes de subir o resto.

## Navegador (testado em `demo/demo.js`)

O arquivo é [demo/continuo.js](../demo/continuo.js). O câmbio é conta pura, e serve também para o painel:

```js demo/continuo.js#cambio
/** Câmbio automático. tetos: a velocidade, em m/s, em que cada marcha chega ao giro de troca. Barco, avião e carro elétrico têm uma só: [velocidade máxima].
 *  desce fica abaixo de sobe * tetos[i] / tetos[i + 1]; acima disso, o carro troca de marcha sem parar. */
export function criarCambio({ tetos = [14, 25, 36, 47, 58], lenta = 900, sobe = 6200, desce = 3000, troca = 0.15 } = {}) {
  let marcha = 0, falta = 0;
  return (v, gas, dt) => {
    const giroEm = (m) => sobe * v / tetos[m]; // dentro da marcha, o giro é proporcional à velocidade
    falta -= dt;
    const passo = falta > 0 ? 0 : giroEm(marcha) > sobe && marcha < tetos.length - 1 ? 1 : giroEm(marcha) < desce && marcha > 0 ? -1 : 0;
    if (passo) { marcha += passo; falta = troca; }
    return { marcha: marcha + 1, giro: Math.max(lenta + 1500 * gas, Math.min(giroEm(marcha), sobe * 1.1)), trocando: falta > 0 }; // parado, o gás já sobe o giro
  };
}
```

```js demo/continuo.js#motor
/** A altura do motor é o número de explosões por segundo. No de 4 tempos, cada cilindro explode uma vez a cada duas voltas. */
export const hzDoMotor = (giro, cilindros = 4) => giro / 60 * cilindros / 2;

/** Leva o parâmetro até o valor em uns 0,1 s, a partir de onde ele está. Trocar o .value do volume estala. */
const vai = (ctx, parametro, valor, tempo = 0.04) => parametro.setTargetAtTime(valor, ctx.currentTime, tempo);

export function criarMotor(ctx, destino, { cilindros = 4, volume = 0.15 } = {}) {
  const saida = new GainNode(ctx, { gain: 0 }), filtro = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 400 });
  const aperto = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.5)) }); // distorce: cria os agudos que o celular consegue tocar
  aperto.connect(filtro).connect(saida).connect(destino);
  const ondas = [[1, 0.5], [0.5, 0.25], [1.51, 0.1]].map(([vezes, parte]) => { // explosões, a diferença entre os cilindros e um ronco que bate com elas
    const osc = new OscillatorNode(ctx, { type: 'sawtooth', frequency: hzDoMotor(900, cilindros) * vezes });
    osc.connect(new GainNode(ctx, { gain: parte })).connect(aperto);
    osc.start();
    return { osc, vezes };
  });
  return {
    ajustar({ giro, gas = 0, trocando = false, ligado = true }) {
      for (const { osc, vezes } of ondas) vai(ctx, osc.frequency, hzDoMotor(giro, cilindros) * vezes);
      vai(ctx, filtro.frequency, 300 + giro * 0.15 + gas * 1500); // o gás abre o som, além de aumentar
      vai(ctx, saida.gain, ligado ? volume * (trocando ? 0.3 : 0.45 + 0.55 * gas) : 0); // na troca, a embreagem corta a força
    },
    parar() { vai(ctx, saida.gain, 0); for (const { osc } of ondas) osc.stop(ctx.currentTime + 0.4); },
  };
}
```

```js demo/continuo.js#chiado
/** Dois segundos de ruído, um só para o jogo inteiro. */
export function criarRuido(ctx, sorteio = Math.random) {
  const ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), dados = ruido.getChannelData(0);
  for (let i = 0; i < dados.length; i++) dados[i] = sorteio() * 2 - 1;
  return ruido;
}

/** Ruído filtrado que nunca para. Quem muda é o volume e a frequência do filtro. */
export function criarChiado(ctx, destino, ruido, { tipo = 'bandpass', Q = 1, inicio = 0 } = {}) {
  const fonte = new AudioBufferSourceNode(ctx, { buffer: ruido, loop: true }), filtro = new BiquadFilterNode(ctx, { type: tipo, Q }), saida = new GainNode(ctx, { gain: 0 });
  fonte.connect(filtro).connect(saida).connect(destino);
  fonte.start(0, inicio); // cada um começa em outro ponto: no mesmo, dois chiados viram um só
  return {
    ajustar(volume, hz) { vai(ctx, saida.gain, volume); vai(ctx, filtro.frequency, hz); },
    parar() { vai(ctx, saida.gain, 0); fonte.stop(ctx.currentTime + 0.4); },
  };
}
```

```js demo/continuo.js#carro
/** Tudo o que soa sem parar em um carro. v em m/s, negativa de ré; gas, derrapa e molhado de 0 a 1. Chame a cada quadro, com ligado: false no menu e na pausa. */
export function criarSomDoCarro(ctx, destino, { sorteio, ...opcoes } = {}) {
  const ruido = criarRuido(ctx, sorteio), cambio = criarCambio(opcoes), motor = criarMotor(ctx, destino, opcoes);
  const pneu = criarChiado(ctx, destino, ruido, { Q: 6 }), vento = criarChiado(ctx, destino, ruido, { Q: 0.6, inicio: 0.7 }), agua = criarChiado(ctx, destino, ruido, { tipo: 'highpass', inicio: 1.3 });
  return {
    quadro({ v, gas, derrapa = 0, molhado = 0, ligado = true }, dt) {
      v = Math.abs(v); // de ré, ou rodando de costas em uma derrapada
      const estado = cambio(v, gas, dt), sim = ligado ? 1 : 0;
      motor.ajustar({ ...estado, gas, ligado });
      pneu.ajustar(sim * derrapa * Math.min(1, v / 10) * 0.5, 850 + 10 * v + 250 * derrapa);
      vento.ajustar(sim * (v / 60) ** 2 * 0.15, 300 + 9 * v);
      agua.ajustar(sim * molhado * Math.min(1, v / 25) * 0.035, 2600);
      return estado; // o painel mostra o mesmo giro e a mesma marcha que se ouvem
    },
    parar() { for (const x of [motor, pneu, vento, agua]) x.parar(); },
  };
}

/** Aba escondida para o laço do jogo, e não o som: sem isto, o motor fica preso na última nota. pausado: só para quem pausa o jogo com ctx.suspend(). */
export const calarNaAbaEscondida = (ctx, pausado) => document.addEventListener('visibilitychange', () => document.hidden ? ctx.suspend() : pausado?.() || ctx.resume());
```

No jogo: crie depois do primeiro toque, com `calarNaAbaEscondida(ctx, () => pausado)` e `const som = criarSomDoCarro(ctx, efeitos)`, e chame `som.quadro({ v, gas, derrapa }, dt)` uma vez por quadro. Para um rival, use só `criarMotor` e passe como `destino` um `PannerNode` na posição dele.

## Godot (testado em `demo/teste.gd`)

Os laços saem de `demo/sintese.gd`, que está em [godot.md](godot.md): copie os três arquivos. O câmbio:

```gdscript demo/cambio.gd#cambio
extends RefCounted
## Câmbio automático: da velocidade, em metros por segundo, ao giro do motor.

## A velocidade em que cada marcha chega ao giro de troca. Barco, avião e carro elétrico têm uma só: [velocidade máxima].
var tetos: Array[float] = [14.0, 25.0, 36.0, 47.0, 58.0]
var lenta := 900.0
var sobe := 6200.0
var desce := 3000.0 # abaixo de sobe * tetos[i] / tetos[i + 1]; acima disso, o carro troca de marcha sem parar
var troca := 0.15 # segundos com a embreagem no fundo

var marcha := 0
var giro := lenta
var falta := 0.0

func quadro(v: float, gas: float, delta: float) -> void:
	falta -= delta
	if falta <= 0.0:
		if _em(v) > sobe and marcha < tetos.size() - 1:
			marcha += 1
			falta = troca
		elif _em(v) < desce and marcha > 0:
			marcha -= 1
			falta = troca
	giro = maxf(lenta + 1500.0 * gas, minf(_em(v), sobe * 1.1)) # parado, o gás já sobe o giro

func _em(v: float) -> float: # dentro da marcha, o giro é proporcional à velocidade
	return sobe * v / tetos[marcha]
```

O som do carro é um nó, filho do carro:

```gdscript demo/continuo.gd#continuo
extends Node
## O que soa sem parar em um carro: motor, pneu, vento e água. Cada um é um laço calculado no _ready(), e o jogo só muda a altura e o volume.

const Sintese := preload("sintese.gd")
const Cambio := preload("cambio.gd")
const GIRO_DO_LACO := 3000.0 # o laço do motor é gravado neste giro, e pitch_scale leva aos outros

@export var cilindros := 4
@export var volume := 0.5
@export var bus := &"Efeitos"

static var lacos: Dictionary[int, Array] = {} # calculados uma vez por número de cilindros: os rivais usam os mesmos

var cambio := Cambio.new()
var solto: AudioStreamPlayer # motor sem gás, abafado
var cheio: AudioStreamPlayer # motor com gás, aberto
var pneu: AudioStreamPlayer
var vento: AudioStreamPlayer
var agua: AudioStreamPlayer

func _ready() -> void:
	if cilindros not in lacos:
		lacos[cilindros] = [laco_de_motor(500.0, cilindros), laco_de_motor(2500.0, cilindros), laco_de_chiado(1100.0, 6.0), laco_de_chiado(500.0, 0.6), laco_de_chiado(2600.0, 1.0, true)]
	var prontos := lacos[cilindros].map(_tocar)
	solto = prontos[0]
	cheio = prontos[1]
	pneu = prontos[2]
	vento = prontos[3]
	agua = prontos[4]

## Chame a cada quadro, com ligado = false no menu. gas, derrapa e molhado vão de 0 a 1; v, em m/s, negativa de ré.
func quadro(delta: float, v: float, gas: float, derrapa := 0.0, molhado := 0.0, ligado := true) -> void:
	v = absf(v) # de ré, ou rodando de costas em uma derrapada: volume negativo vira NaN, e o pneu emudece
	cambio.quadro(v, gas, delta)
	var geral := volume if ligado else 0.0
	var forca := geral * (0.3 if cambio.falta > 0.0 else 0.45 + 0.55 * gas) # na troca, a embreagem corta a força
	var altura := cambio.giro / GIRO_DO_LACO
	_levar(solto, forca * (1.0 - gas), altura, delta)
	_levar(cheio, forca * gas, altura, delta)
	_levar(pneu, geral * 0.7 * derrapa * minf(1.0, v / 10.0), (850.0 + 10.0 * v + 250.0 * derrapa) / 1100.0, delta)
	_levar(vento, geral * 0.6 * minf(1.0, pow(v / 60.0, 2.0)), (300.0 + 9.0 * v) / 500.0, delta)
	_levar(agua, geral * 0.5 * molhado * minf(1.0, v / 25.0), 1.0, delta)

func _levar(t: AudioStreamPlayer, alvo: float, altura: float, delta: float) -> void: # chega em uns 0,1 s, em qualquer taxa de quadros
	var k := 1.0 - exp(-delta / 0.04)
	t.volume_linear = lerpf(t.volume_linear, alvo, k)
	t.pitch_scale = lerpf(t.pitch_scale, altura, k)

func _tocar(laco: AudioStreamWAV) -> AudioStreamPlayer:
	var t := AudioStreamPlayer.new()
	t.stream = laco
	t.volume_linear = 0.0
	t.bus = bus
	add_child(t)
	t.play()
	return t

## A altura do motor é o número de explosões por segundo. No de 4 tempos, cada cilindro explode uma vez a cada duas voltas.
static func hz_do_motor(giro: float, quantos: int) -> float:
	return giro / 60.0 * quantos / 2.0

## Dois segundos de motor: explosões, a diferença entre os cilindros (metade da altura) e um ronco que bate com elas. corte: onde o agudo começa a sumir.
static func laco_de_motor(corte: float, quantos: int) -> AudioStreamWAV:
	var hz := hz_do_motor(GIRO_DO_LACO, quantos)
	var k := 1.0 - exp(-TAU * corte / Sintese.TAXA)
	var s := PackedFloat32Array()
	s.resize(Sintese.TAXA * 2) # em 2 s, hz, hz / 2 e hz * 1,52 dão voltas inteiras: é o que fecha o laço sem estalo
	var a := 0.0
	var b := 0.0
	for i in range(-2000, s.size()): # antes do zero, só para o filtro chegar ao regime
		var f := hz * i / Sintese.TAXA
		var x := tanh(2.5 * (fposmod(f, 1.0) - 0.5 + 0.5 * fposmod(f * 0.5, 1.0) - 0.25 + 0.2 * fposmod(f * 1.52, 1.0) - 0.1))
		a += k * (x - a)
		b += k * (a - b)
		if i >= 0:
			s[i] = b
	return Sintese.onda(s, true)

## Dois segundos de chiado em volta de hz, ou só acima dele. O filtro entra em regime no fim do mesmo ruído: é o que fecha o laço.
static func laco_de_chiado(hz: float, q: float, so_agudo := false) -> AudioStreamWAV:
	var acaso := RandomNumberGenerator.new()
	acaso.seed = int(hz) # cada chiado com o seu sorteio
	var cru := PackedFloat32Array()
	cru.resize(Sintese.TAXA * 2)
	for i in cru.size():
		cru[i] = acaso.randf_range(-1.0, 1.0)
	var n := cru.size()
	var s := PackedFloat32Array()
	s.resize(n)
	var f := 2.0 * sin(PI * hz / Sintese.TAXA)
	var grave := 0.0
	var meio := 0.0
	for i in range(-4000, n):
		grave += f * meio
		var agudo := cru[(i + n) % n] - grave - meio / q
		meio += f * agudo
		if i >= 0:
			s[i] = agudo if so_agudo else meio
	return Sintese.onda(s, true)
```

No `_physics_process` do carro: `som.quadro(delta, velocidade, gas, derrapa)`.

- **Os cinco laços levam de 0,1 a 0,5 s para calcular,** conforme a carga da máquina, na primeira vez, e os outros carros usam os mesmos. Crie o nó na tela de carregar.
- **Rival em 3D:** troque `AudioStreamPlayer` por `AudioStreamPlayer3D`, que tem as mesmas propriedades, e deixe só o motor.
- **`get_tree().paused` cala o carro sozinho** (medido). No navegador, passe `ligado: false`.
- **Há dois laços de motor, um abafado e um aberto,** em vez de um filtro no barramento: o filtro não funciona no som padrão da exportação web, e pediria um barramento por carro.

## Verifique

- Imprima `giro`, `marcha` e a altura esperada, e grave a saída: a frequência mais forte precisa ser `giro ÷ 60 × cilindros ÷ 2`.
- Segure a velocidade em cima da troca por 5 s: no máximo uma troca.
- Bata o gás dez vezes seguidas, com fone: nenhum estalo.
- Dirija de olhos fechados até a freada. Dá para saber a marcha, e quando o pneu soltou?

## Armadilhas

- **Altura presa à velocidade, sem marchas:** o som sobe para sempre, parece aspirador, e perto do máximo não diz mais nada.
- **Criar e destruir o som a cada derrapada** estala e perde o começo. O chiado toca sempre, e o volume é zero.
- **Dois chiados que começam no mesmo ponto do mesmo ruído** se somam como um só. Cada um começa em outro instante.
- **`setTargetAtTime` chega perto, e não chega no valor.** Para parar de vez, leve a zero e chame `stop()` 0,4 s depois.
- **Pausa ou aba escondida com o motor preso em uma nota:** o laço do jogo parou, e o som não.
