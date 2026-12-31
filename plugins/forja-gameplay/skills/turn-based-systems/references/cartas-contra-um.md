# Cartas contra um inimigo só

**Prova:** executado no Godot 4.8, em `demo/teste.gd`, com a tela e os botões; e em Node, em `scripts/duelo.mjs --teste`. As duas versões dão a mesma luta, e o motor grande também: 25 lutas com os mesmos comandos, comparadas sorteio por sorteio.

É o motor do jogo de montar baralho no caminho: um herói, um inimigo por luta, a intenção dele à vista. São 220 linhas no Godot e 140 na web, contra 820 da `Mesa`.

| Fique no `Duelo` | Passe para a `Mesa` quando |
|---|---|
| um inimigo por vez | houver dois inimigos na tela, ou dois heróis |
| dano fixo | o golpe puder errar ou variar |
| cartas que batem, protegem, compram e põem estados | uma carta mudar outra da mão, ou alguém reagir no meio do golpe |
| prévia, save no meio, a mesma luta com a mesma semente | precisar de desfazer, mapa, rede ou adversário que joga cartas |

## Copiar

- **Godot:** [demo/duelo.gd](../demo/duelo.gd), que não usa nós, e os dados de [demo/duelo.json](../demo/duelo.json).
- **Web:** o trecho `duelo` de [scripts/duelo.mjs](../scripts/duelo.mjs), e os mesmos dados.

Cartas e jogadas do inimigo ficam na mesma lista, `acoes`. O inimigo tem um `plano`: as jogadas em ordem, em roda. Uma lista dentro dele é sorteio, e repetir o nome ali aumenta a chance:

```json
{ "acoes": {
    "golpe":     { "custo": 1, "faz": [{ "tipo": "golpe", "n": 6 }] },
    "investida": { "custo": 1, "faz": [{ "tipo": "golpe", "n": 5 }, { "tipo": "soma", "campo": "bloqueio", "n": 4, "em": "eu" }] },
    "uivo":      { "alvo": "eu", "faz": [{ "tipo": "soma", "campo": "bloqueio", "n": 9 }] },
    "pancada":   { "faz": [{ "tipo": "golpe", "n": 17 }] } },
  "estados": { "veneno": { "dano": 3 }, "fraco": { "forca": 75 }, "exposto": { "sofre": 150 } },
  "inimigos": { "javali": { "vida": 60, "plano": ["uivo", "pancada", ["mordida", "rasgo"]] } } }
```

Os efeitos são `golpe`, `cura`, `comprar` e `soma`, em `bloqueio`, `energia` ou um estado. Estado dura turnos: cai em 1 no fim da vez de quem carrega. O efeito cai no outro lado, a não ser com `"alvo": "eu"` na carta ou `"em": "eu"` no efeito: sem isso, "cause 6 e cure 3" cura o inimigo. Rode `node scripts/duelo.mjs dados.json` a cada mudança: ele acusa nome errado, também para o jogo em Godot.

## A intenção

A regra inteira. Guarde a jogada e nunca o número, e mostre o que sai de `anuncio()`:

```gdscript demo/duelo.gd#intencao
## Decide a próxima jogada do inimigo e guarda o NOME dela. O número nunca é guardado: ele sai de anuncio(), com o jogo de agora.
func planejar() -> void:
	var plano: Array = dados.inimigos[e.inimigo].plano # roda em ordem; uma lista dentro dele é sorteio
	var passo: Variant = plano[e.plano % plano.size()]
	var opcoes: Array = passo if passo is Array else [passo]
	e.plano += 1
	e.intencao = opcoes[sortear() % opcoes.size() if opcoes.size() > 1 else 0]
	contar("planejou", {"acao": e.intencao})

## Faz o que anunciou. Sem intenção (atordoado, por exemplo: e.intencao = ""), perde a vez.
func vez_do_monstro() -> void:
	var acao: String = e.intencao
	e.monstro.bloqueio = 0
	e.intencao = ""
	batidas = []
	contar("agiu", {"acao": acao})
	if acao != "":
		efeitos(dados.acoes[acao], "monstro", "heroi")
	if e.fim == "":
		fim_da_vez("monstro")
	if e.fim == "":
		planejar()

## Para desenhar em cima do inimigo: {"acao", "golpes": [7, 7], "perde": 9, "cai": false}. golpes é o número do ícone; perde, a vida que sai se o herói passar agora, já com o bloqueio dele.
## É a vez do inimigo de verdade, jogada em uma cópia: fraco, bloqueio e veneno mudam o número sozinhos. Chame de novo a cada fato. {} quando não há intenção.
func anuncio() -> Dictionary:
	if e.fim != "" or e.intencao == "":
		return {}
	var d = copia()
	d.e.heroi.vida += 9999 # senão, o golpe que mata esconderia os seguintes
	d.passar()
	var perde: int = mini(e.heroi.vida, e.heroi.vida + 9999 - d.e.heroi.vida)
	return {"acao": e.intencao, "golpes": d.batidas, "perde": perde, "cai": perde == e.heroi.vida}
```

```js scripts/duelo.mjs#intencao
/** Decide a próxima jogada do inimigo e guarda o NOME dela. O número nunca é guardado: ele sai de anuncio(), com o jogo de agora. */
planejar() {
  const { e } = this, { plano } = this.dados.inimigos[e.inimigo], opcoes = [plano[e.plano % plano.length]].flat(); // o plano roda em ordem; uma lista dentro dele é sorteio
  e.plano++;
  e.intencao = opcoes[opcoes.length > 1 ? this.sortear() % opcoes.length : 0];
  this.contar('planejou', { acao: e.intencao });
}
/** Faz o que anunciou. Sem intenção (atordoado, por exemplo: e.intencao = ''), perde a vez. */
vezDoMonstro() {
  const { e } = this, acao = e.intencao;
  e.monstro.bloqueio = 0;
  e.intencao = '';
  this.batidas = [];
  this.contar('agiu', { acao });
  if (acao) this.efeitos(this.dados.acoes[acao], 'monstro', 'heroi');
  if (!e.fim) this.fimDaVez('monstro');
  if (!e.fim) this.planejar();
}
/** Para desenhar em cima do inimigo: { acao, golpes: [7, 7], perde: 9, cai: false }. golpes é o número do ícone; perde, a vida que sai se o herói passar agora, já com o bloqueio dele.
 *  É a vez do inimigo de verdade, jogada em uma cópia: fraco, bloqueio e veneno mudam o número sozinhos. Chame de novo a cada fato. */
anuncio() {
  const { heroi, fim, intencao: acao } = this.e, d = this.copia();
  if (fim || !acao) return null;
  d.e.heroi.vida += 9999; // senão, o golpe que mata esconderia os seguintes
  d.passar();
  const perde = Math.min(heroi.vida, heroi.vida + 9999 - d.e.heroi.vida);
  return { acao, golpes: d.batidas, perde, cai: perde === heroi.vida };
}
```

Calcular o número com `fraco` e `exposto` de agora erra: `exposto` com 1 turno acaba no fim da vez do herói, antes do golpe. Por isso a conta é a vez de verdade, em uma cópia.

## A tela no Godot (testada em `demo/teste.gd`)

Uma cena com um `Label` em cima do inimigo, um `HBoxContainer` para a mão e um `Button` para passar, ligados no Inspector. Vida, bloqueio e energia são seus: desenhe-os em `_desenhar()`, a partir de `visto.heroi` e `visto.monstro`. Com a árvore pausada, a tela para no meio da jogada e continua de onde estava.

```gdscript demo/duelo_na_tela.gd#tela
extends Control
## Liga o Duelo à tela. Toca um fato por vez e desenha "visto", o estado daquele instante: duelo.e já está no fim da jogada.
signal tocou(fato: Dictionary) # som, número e tremor entram aqui
signal acabou(quem: String) # quem venceu: "heroi" ou "monstro"

const TEMPO := {"jogou": 0.15, "agiu": 0.35, "dano": 0.3, "comprou": 0.06} # segundos por fato; o resto muda na hora. Ponto de partida
@export var intencao: Label # em cima do inimigo
@export var mao: Container
@export var passar: Button

var duelo: Duelo
var visto := {}
var _falta := 0.0

func comecar(novo_duelo: Duelo) -> void:
	duelo = novo_duelo
	if not passar.pressed.is_connected(_ao_passar):
		passar.pressed.connect(_ao_passar)

func _process(dt: float) -> void:
	if duelo == null or get_tree().paused: # a pilha de telas da game-ui deixa a mesa em PROCESS_MODE_ALWAYS: sem isto, o golpe final cairia com a pausa aberta
		return
	_falta -= dt
	while _falta <= 0.0 and duelo.fatos:
		var fato: Dictionary = duelo.fatos.pop_front()
		visto = fato.e
		_falta += TEMPO.get(fato.tipo, 0.0)
		_desenhar()
		tocou.emit(fato)
	_falta = maxf(0.0, _falta)
	passar.disabled = ocupada()
	if not ocupada() and duelo.e.fim != "":
		var quem: String = duelo.e.fim
		duelo = null
		acabou.emit(quem)

func ocupada() -> bool: # enquanto conta, não aceita clique
	return _falta > 0.0 or not duelo.fatos.is_empty()

func _ao_passar() -> void:
	if duelo and not ocupada():
		duelo.passar()

func _ao_jogar(n: int) -> void:
	if duelo and not ocupada():
		duelo.jogar(n) # devolve o motivo da recusa: mostre se não for ""

func _desenhar() -> void:
	var agora := Duelo.new(duelo.dados, visto)
	intencao.text = dizer(agora.anuncio())
	for velha in mao.get_children():
		mao.remove_child(velha)
		velha.queue_free()
	for n: int in visto.mao:
		var carta := Button.new()
		carta.text = "%s (%d)" % [visto.cartas[n], agora.carta(n).custo]
		carta.disabled = agora.pode(n) != ""
		carta.pressed.connect(_ao_jogar.bind(n))
		mao.add_child(carta)

## "9", "4 x3", "9 (perde 4)", "se prepara". Vazio enquanto ele age.
static func dizer(a: Dictionary) -> String:
	if a.is_empty():
		return ""
	var golpes: Array = a.golpes
	if golpes.is_empty():
		return "se prepara (perde %d)" % a.perde if a.perde > 0 else "se prepara"
	var soma: int = golpes.reduce(func(x: int, y: int) -> int: return x + y)
	var numero := " + ".join(golpes)
	if golpes.count(golpes[0]) == golpes.size():
		numero = "%d x%d" % [golpes[0], golpes.size()] if golpes.size() > 1 else str(soma)
	if a.cai:
		return numero + " (mata)"
	return numero if a.perde == soma else "%s (perde %d)" % [numero, a.perde]
```

## A tela na web (testada em `scripts/duelo.mjs`)

```js scripts/duelo.mjs#tela
/** Toca um fato por vez. Chame quadro(dt) a cada desenho e desenhe visto, nunca duelo.e, que já está no fim da jogada. tocar(fato) começa a animação e devolve os segundos dela. */
export class Tela {
  constructor(duelo, tocar) { Object.assign(this, { duelo, tocar, falta: 0, visto: duelo.fatos[0]?.e ?? duelo.e }); }
  get ocupada() { return this.falta > 0 || this.duelo.fatos.length > 0; } // enquanto for true, não aceite clique
  quadro(dt) {
    this.falta -= dt;
    while (this.falta <= 0 && this.duelo.fatos.length) {
      const fato = this.duelo.fatos.shift();
      this.visto = fato.e;
      this.falta += this.tocar(fato) || 0; // sem o || 0, um fato que não devolve tempo trava a tela para sempre
    }
    this.falta = Math.max(0, this.falta);
  }
  /** O texto em cima do inimigo: "9", "4 x3", "9 (perde 4)", "se prepara". Vazio enquanto ele age. */
  get intencao() {
    const a = new Duelo(this.duelo.dados, this.visto).anuncio(), soma = a?.golpes.reduce((x, y) => x + y, 0);
    if (!a) return '';
    if (!a.golpes.length) return a.perde ? `se prepara (perde ${a.perde})` : 'se prepara';
    const iguais = a.golpes.every((n) => n === a.golpes[0]), numero = !iguais ? a.golpes.join(' + ') : a.golpes.length > 1 ? `${a.golpes[0]} x${a.golpes.length}` : `${soma}`;
    return numero + (a.cai ? ' (mata)' : a.perde === soma ? '' : ` (perde ${a.perde})`);
  }
}
```

## Ligar no seu projeto

Não executado aqui: depende dos nós da sua cena, ou do seu desenho.

```gdscript
var dados: Dictionary = Duelo.inteiros(JSON.parse_string(FileAccess.get_file_as_string("res://duelo.json")))

func lutar(contra: String, vida: int, baralho: Array) -> void: # a vida e o baralho de agora: na primeira luta, os de dados.heroi
	$Luta.comecar(Duelo.novo(dados, contra, randi(), vida, baralho))
```

```js
const duelo = Duelo.novo(dados, 'lobo', semente), tela = new Tela(duelo, (fato) => ({ dano: 0.3, agiu: 0.35, jogou: 0.15 })[fato.tipo] ?? 0);
function quadro(dt) {
  tela.quadro(dt); desenhar(tela.visto, tela.intencao);
  if (!tela.ocupada && duelo.e.fim) acabou(duelo.e.fim, duelo.e.heroi.vida); // "heroi" ou "monstro". A luta seguinte é outro Duelo e outra Tela
}
const clicarNaCarta = (n) => tela.ocupada || duelo.jogar(n);
```

Com a carta na mão, `duelo.prever(n)` dá `{ tira, cai, perde }`: quanto sai do inimigo, se ele cai, e quanto o herói ainda perde depois dela.

## Salvar

O save da luta é `duelo.e`, com a vida e o baralho da corrida em volta. Para abrir: `Duelo.new(dados, Duelo.inteiros(salvo))` no Godot, `new Duelo(dados, salvo)` na web. A intenção e a sorte vão junto: fechar e abrir não troca a jogada nem a próxima carta. Quando a corrida acaba, use o `apagar()` da `save-system`: sem ele, a cópia de segurança traz a corrida perdida de volta.

## Os números

`corrida`, nos dados, é a lista de lutas, com a cura e a carta que vêm depois de cada uma. Três robôs jogam a corrida inteira:

```bash
node scripts/duelo.mjs dados.json --robos 200 > medido.json
```

Medido em 30/12/2026, com 200 corridas do exemplo por robô:

| Robô | O que faz | Vence a corrida | Luta a luta |
|---|---|---|---|
| simples | gasta a energia na ordem da mão, sem olhar a intenção | 1% | 100, 100, 93, 9, 12% |
| médio | olha a intenção, uma carta por vez | 40% | 100, 100, 100, 72, 55% |
| bom | planeja o turno, três cartas à frente | 94% | 100, 100, 100, 98, 96% |

Se está bom, e o que mexer quando não está, é com a `difficulty-balance`: `python3 sequencia.py --medido medido.json`.

## Mudar

- **Força, armadura, "sempre causa mais 2":** em `dano()`, e só ali. A carta, o ícone e o golpe já contam com ela.
- **Efeito novo:** um caso em `efeitos()`, que muda o estado e chama `contar()`. A prévia, a intenção e o save já contam com ele.
- **Atordoar:** `e.intencao = ""`. O inimigo perde a vez e planeja de novo.
- **Ir para a `Mesa`:** `{ "tipo": "golpe", "n": 6 }` vira `{ "tipo": "golpe", "chance": 100, "dano": [6, 6] }`; o herói e cada inimigo viram um item de `tipos`, com `vel`, `energia` e `acoes`; o `plano` fica igual. O teste faz essa troca e joga as mesmas lutas nos dois.
