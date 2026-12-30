# Turn-based systems na web

**Prova:** executado em Node, em `scripts/turnos.mjs --teste`: 4.500 comandos sorteados em cinco jogos, com desfazer, refazer, salvar e repetir; grade comparada com a força bruta em 90 mapas; prévia comparada com 10 mil sorteios.

Copie [scripts/turnos.mjs](../scripts/turnos.mjs): um arquivo, sem dependência, igual no navegador e no servidor. Ele exporta `Partida`, `Mesa`, `Grade`, `FilaDaTela`, `Gravacao`, `pensar`, `conferirDados` e `EXEMPLOS`, com um jogo de cada tipo para partir dele.

**Cartas contra um inimigo só?** Não precisa deste motor: abra [cartas-contra-um.md](cartas-contra-um.md).

## Ligar na tela

```js scripts/turnos.mjs#partida
/** Liga as regras à tela. Chame quadro(dt) a cada desenho e desenhe fila.visto. tocar(fato, visto) começa a animação e devolve os segundos dela. */
export class Partida {
  constructor(dados, semente, tocar, ladosDaMaquina = []) {
    this.gravacao = new Gravacao(dados, semente);
    this.maquina = ladosDaMaquina;
    this.fila = new FilaDaTela(this.mesa.inicio, tocar);
    this.fila.receber(this.mesa.fatos);
  }
  get mesa() { return this.gravacao.mesa; }
  get esperando() { return !this.fila.ocupada && !this.mesa.e.fim && !this.maquina.includes(this.mesa.ladoDaVez()); }
  quadro(dt) {
    this.fila.quadro(dt);
    if (!this.fila.ocupada && this.maquina.includes(this.mesa.ladoDaVez()) && !this.mesa.e.fim) this.mandar(pensar(this.mesa)); // uma jogada por vez, e só depois da animação da anterior
  }
  /** O clique vira comando. Devolve '' ou o motivo, para a tela explicar. Para acender as casas, mesa.destinos(u).casas; para mostrar o golpe antes, mesa.prever(cmd). */
  pedir(cmd) { return this.esperando ? this.mandar(cmd) : 'espere'; }
  mandar(cmd) { const r = this.gravacao.fazer(cmd); this.fila.receber(r.fatos); return r.motivo; }
  desfazer() {
    if (!this.esperando || !this.mesa.podeDesfazer) return false;
    this.gravacao.desfazer();
    this.fila.igualar(this.mesa.e);
    return true;
  }
}
```

Com o three.js, o Phaser ou o Canvas, é isto (não executado aqui, porque depende do seu desenho):

```js
const p = new Partida(dados, semente, (fato) => {
  if ('casa' in fato) { animar(fato.quem, fato.casa, 0.12); return 0.12; } // andou, ou foi empurrado
  if (fato.tipo === 'dano') { mostrarNumero(fato.quem, fato.n); return 0.3; }
  return 0; // o resto muda na hora
}, ['rubro']);
renderer.setAnimationLoop((agora) => { p.quadro(dt(agora)); desenhar(p.fila.visto); });
```

Desenhe `p.fila.visto`, e nunca `p.mesa.e`: a mesa já está no fim da jogada. Depois de `desfazer()`, de pular ou de abrir um save, pare as animações em curso e ponha cada boneco no lugar que `visto` diz. A animação esquecida leva o boneco de volta para a casa errada.

| Para | Use |
|---|---|
| acender onde dá para andar | `mesa.destinos(u).casas` |
| desenhar o caminho | `Grade.caminho(mesa.destinos(u).veio, casa)` |
| área que o inimigo alcança | `mesa.ameaca(inimigo)` |
| "70%, 2 a 4, derruba 47%, pode aparar" | `mesa.prever(cmd)` → `{ b1: { chance, min, max, cai, pergunta: ['aparar'], aproximado } }` |
| desenhar a mão | `p.fila.visto.h1.mao` são números. A carta `n` é `p.fila.cartas[n]`, com `acao` e `custo` de agora; o texto dela está em `dados.acoes[acao]` |
| jogar a carta que muda outra | `{ tipo: 'agir', quem, carta: 4, alvo: '', outra: 7 }` |
| acelerar e pular | `p.fila.velocidade = 3`, e divida a duração da animação por ele; `p.fila.pular()`, e ponha cada boneco no lugar de `visto` |
| barra de ordem | `mesa.ordem(8)` |
| ícone da intenção, com a fila vazia | `mesa.anuncio('m1')` → `{ acao, alvo, bruto: { h1: { min, max, ... } }, previsto }`. `bruto` é o número do ícone; `previsto`, a vida que sai mesmo. Durante a animação, só o nome: `p.fila.visto.m1.intencao` |
| botões da reação | `mesa.e.espera.opcoes`, e responda com `{ tipo: 'responder', quem, reacao }` (`''` recusa) |
| salvar | `p.gravacao.salvar()`, que devolve um texto em JSON |
| abrir | `p.gravacao = Gravacao.abrir(dados, texto)`, e depois `p.fila.igualar(p.mesa.e)` |
| achar onde um replay se perdeu | `repetir(dados, registro).errado` |

## O miolo

Só estas funções escrevem no estado. Leia antes de mudar uma regra:

```js scripts/turnos.mjs#miolo
/** O único lugar que escreve no estado. Guarda o valor antigo: desfazer é ler o diário de trás para frente. Lista não leva push: troque por outra. */
mudar(alvo, campo, valor) {
  if (!(campo in alvo)) throw new Error(`campo que não existe: ${campo}`);
  if (alvo[campo] === valor) return;
  this.diario.push([alvo, campo, alvo[campo]]);
  alvo[campo] = valor;
}
static voltar(diario) { for (let i = diario.length - 1; i >= 0; i--) { const [alvo, campo, antes] = diario[i]; alvo[campo] = antes; } }

/** O que a tela vai mostrar. "muda" leva todo campo de boneco que mudou desde o fato anterior, e "cartas", o das cópias de carta: nada muda sem a tela saber. */
fato(tipo, extra = {}) {
  if (this.explorar) return;
  const muda = {}, cartas = {};
  for (const [alvo, campo] of this.diario.slice(this.contados)) if (alvo !== this.e) ((alvo.lado ? muda : cartas)[alvo.id ?? alvo.carta] ??= {})[campo] = alvo[campo];
  this.contados = this.diario.length;
  this.fatos.push({ tipo, ...extra, muda, cartas });
}

/** Confere, aplica e devolve os fatos. Um erro no meio devolve o estado de antes. */
fazer(cmd) {
  const motivo = this.validar(cmd);
  if (motivo) return { ok: false, motivo, fatos: [] };
  this.limpar();
  try { COMANDOS[cmd.tipo](this, cmd); this.resolver(); } catch (erro) { Mesa.voltar(this.diario); throw erro; }
  if (this.diario.slice(this.contados).some(([alvo]) => alvo !== this.e)) this.fato('ajuste'); // efeito novo que mudou um boneco ou uma carta e esqueceu de avisar
  this.historico.push({ cmd, diario: this.diario, revelou: this.revelou });
  return { ok: true, motivo: '', fatos: this.fatos };
}
desfazer() {
  const h = this.historico.pop();
  if (h) Mesa.voltar(h.diario);
  return h?.cmd;
}
/** Para o jogador: só volta o que não sorteou, não comprou carta, não causou reação e não passou a vez. Senão, desfazer vira espiar. */
get podeDesfazer() { return this.historico.at(-1)?.revelou === false; }

/** A pilha resolve de cima para baixo, e cada efeito pode pôr outros em cima. Ela mora no estado: dá para salvar no meio de uma pergunta. */
empilhar(...efeitos) { this.mudar(this.e, 'pilha', [...this.e.pilha, ...efeitos.reverse()]); } // o primeiro da lista fica em cima
resolver() {
  const { e } = this;
  for (let n = 0; !e.fim && !e.espera; n++) {
    if (!e.pilha.length) {
      if (e.vez.length) return;
      this.empilhar({ tipo: 'proximaVez' }); // ninguém da vez pode mais agir: passou, ou morreu no contra-ataque
    }
    if (n === 500) throw new Error(`laço de efeitos: ${e.pilha.slice(-3).map((x) => x.tipo)}`);
    const x = e.pilha.at(-1);
    this.mudar(e, 'pilha', e.pilha.slice(0, -1));
    if (!x.de || this.vivo(x.de)) EFEITOS[x.tipo](this, x); // quem cai no meio da própria ação não termina o resto dela
  }
}
```

## A prévia

```js scripts/turnos.mjs#previa
/** Todos os resultados possíveis de um comando, cada um com o peso dele. Joga de verdade e desfaz: a prévia e o golpe são a mesma conta.
 *  Com resultados demais, sorteia quatro vezes o limite, com um gerador só dela, e liga aproximou: parar no meio daria uma chance errada. */
ramos(cmd, ler, limite = 256) {
  let saida = [], fila = [[]], dado = 0; // dado 0: enumera; depois, é o gerador do sorteio
  this.aproximou = false;
  while (fila.length) {
    if (!dado && saida.length === limite) { this.aproximou = true; dado = 1; saida = []; fila = Array(4 * limite).fill([]); }
    const roteiro = [...fila.pop()]; let i = 0, peso = 1;
    this.explorar = (pesos) => {
      const total = pesos.reduce((a, b) => a + b);
      if (dado) { dado = (dado * 16807) % 2147483647; let x = dado % total; return pesos.findIndex((p) => (x -= p) < 0); }
      if (i === roteiro.length) {
        const bons = [...pesos.keys()].filter((k) => pesos[k] > 0);
        for (const k of bons.slice(1)) fila.push([...roteiro, k]);
        roteiro.push(bons[0]);
      }
      const k = roteiro[i++];
      peso *= pesos[k] / total;
      return k;
    };
    try { this.fazer(cmd); saida.push({ peso: dado ? 0.25 / limite : peso, valor: ler(this) }); this.desfazer(); } finally { this.explorar = null; }
  }
  return saida;
}
/** Para a tela, antes de confirmar: { b1: { chance: 0.7, min: 2, max: 4, cai: 0.2, pergunta: ['aparar'], aproximado: false } }. Perda negativa é cura.
 *  Os números são os de quem recusa toda pergunta; pergunta diz com o que ele ainda pode responder. */
prever(cmd) {
  const us = Object.values(this.e.unidades), vidas = () => us.map((u) => u.vida), antes = vidas(), r = {};
  if (this.validar(cmd)) return r;
  const recusas = this.recusas = []; let ramos;
  try { ramos = this.ramos(cmd, vidas); } finally { this.recusas = null; }
  const linha = (id) => (r[id] ??= { chance: 0, min: 0, max: 0, cai: 0, pergunta: [], aproximado: this.aproximou });
  for (const { peso, valor } of ramos) us.forEach(({ id }, k) => {
    const perde = antes[k] - valor[k];
    if (!perde) return;
    const x = linha(id), novo = !x.chance;
    Object.assign(x, { chance: x.chance + peso, min: novo ? perde : Math.min(x.min, perde), max: novo ? perde : Math.max(x.max, perde), cai: x.cai + (valor[k] ? 0 : peso) });
  });
  for (const { quem, opcoes } of recusas) linha(quem).pergunta = [...new Set([...linha(quem).pergunta, ...opcoes])];
  return r;
}
```

Cinco alvos com quatro resultados cada dão 1.024. Acima de 256, a prévia sorteia 1.024 partidas e vem com `aproximado: true`: escreva "cerca de 80%", porque o erro chega a 3 pontos. Em golpe de área, dano fixo evita isso.

Tudo o que mexe no acerto fica em uma função. Defesa, altura e vantagem de arma entram nela:

```js scripts/turnos.mjs#acerto
/** O único lugar em que atacante, alvo e casa mexem no golpe. Defesa, altura e vantagem de arma entram aqui: a prévia e a máquina já contam com elas. */
acerto(a, t, { chance }) {
  let por = 100; // do dano, em porcentagem
  for (const [nome, { forca = 100, sofre = 100 }] of Object.entries(this.dados.estados)) {
    if (a[nome] > 0) por = Math.floor((por * forca) / 100);
    if (t[nome] > 0) por = Math.floor((por * sofre) / 100);
  }
  return { chance: Math.max(0, chance - (this.grade?.cobertura[t.em] ?? 0)), por };
}
```

## A intenção do inimigo

Dê um `plano` ao tipo do inimigo. `pensar()` já devolve a jogada anunciada, então a `Partida` não muda:

```js scripts/turnos.mjs#intencao
/** O inimigo que tem "plano" escolhe a próxima jogada no fim da vez dele e guarda a ação e o alvo. O número nunca é guardado: ele sai de anuncio(), com o jogo de agora. */
EFEITOS.planejar = (m, { quem }) => {
  const u = m.vivo(quem), { plano } = u ? m.tipo(u) : {};
  if (!plano) return;
  const opcoes = [plano[u.plano % plano.length]].flat(); // o plano roda em ordem; uma lista dentro dele é sorteio
  m.mudar(u, 'plano', u.plano + 1);
  m.mudar(u, 'intencao', opcoes[m.escolha(opcoes.map(() => 1))]);
  m.mudar(u, 'contra', m.mirar(u));
  m.fato('planejou', { quem, acao: u.intencao, alvo: u.contra });
};
/** Contra quem vai a jogada anunciada: um inimigo ao acaso, ou o aliado que perdeu mais vida. Se o alvo cai antes da hora, o efeito dano chama de novo. */
Mesa.prototype.mirar = function (u) {
  const quer = this.dados.acoes[u.intencao].alvo ?? 'inimigo', falta = (x) => this.tipo(x).vida - x.vida;
  if (quer === 'aliado') return this.vivos.filter((x) => x.lado === u.lado).reduce((a, b) => (falta(b) > falta(a) ? b : a)).id;
  const lista = quer === 'inimigo' ? this.inimigos(u) : [];
  return lista.length ? lista[this.escolha(lista.map(() => 1))].id : '';
};
/** O comando de quem anunciou e está na vez; null se ninguém anunciou. Atordoado (m.mudar(u, 'intencao', '')) ou sem poder agir, passa a vez. */
Mesa.prototype.anunciado = function (quem = this.e.vez[0]) {
  const u = this.e.unidades[quem], cmd = { tipo: 'agir', quem, acao: u?.intencao, alvo: u?.contra };
  if (this.e.fim || this.e.espera || !u || !this.tipo(u).plano) return null;
  return this.validar(cmd) ? { tipo: 'passar', quem } : cmd;
};
/** Para desenhar em cima do inimigo: { acao, alvo, bruto, previsto }, os dois no formato de prever(). bruto.h1.max é o número do ícone; previsto.h1, a vida que sai mesmo, com o bloqueio de agora.
 *  É a vez dele de verdade, jogada em uma cópia: fraco, bloqueio e veneno mudam o número sozinhos. Chame de novo a cada fato. */
Mesa.prototype.anuncio = function (quem) {
  const u = this.vivo(quem), m = new Mesa(this.dados, structuredClone(this.e));
  if (this.e.fim || !u?.intencao) return null;
  for (let n = 0; n < 99 && !m.e.fim && (m.e.espera || !m.e.vez.includes(quem)); n++) m.fazer(m.e.espera ? { tipo: 'responder', quem: m.e.espera.quem, reacao: '' } : { tipo: 'passar', quem: m.e.vez[0] }); // até a vez dele, com todos passando
  const cmd = { tipo: 'agir', quem, acao: u.intencao, alvo: u.contra }, previsto = m.prever(cmd);
  for (const x of m.inimigos(u)) { x.bloqueio = 0; x.vida += 9999; } // a vida que sobra é para o golpe que mata não esconder os seguintes
  return { acao: u.intencao, alvo: u.contra, bruto: m.prever(cmd), previsto };
};
```

## Um efeito novo

Quase tudo cabe nos dados. Quando não couber, o efeito é uma função que lê o estado, chama `mudar()` e avisa a tela com `fato()`. A prévia, o desfazer, a máquina e o save já contam com ele:

```js scripts/turnos.mjs#empurrar
/** Empurra o alvo n casas para longe de quem bateu. Parede, beirada do mapa ou outro boneco no caminho: para ali e leva 2 de dano. */
EFEITOS.empurrar = (m, { de, em, n }) => {
  const alvo = m.vivo(em); // null: o golpe que veio antes já derrubou
  if (!alvo) return;
  const [a, b] = m.grade.rumo(m.e.unidades[de].em, alvo.em), [q, r] = m.grade.eixo(alvo.em);
  for (let i = 1; i <= n; i++) {
    const casa = m.grade.casa(q + a * i, r + b * i);
    if (!(m.grade.custo[casa] > 0) || m.vivos.some((u) => u.em === casa)) { m.empilhar({ tipo: 'dano', em, n: 2 }); return; } // o dano é outro efeito: a morte, a vez e o fim já estão lá
    m.mudar(alvo, 'em', casa);
    m.fato('empurrado', { quem: em, casa });
  }
};
```

Uma carta que muda outra da mão, com `"alvo": "carta"` na ação:

```js scripts/turnos.mjs#baratear
/** Muda outra carta da mão, a que o comando trouxe em "outra". Cada cópia é um registro em e.copias: as outras iguais não mudam. Para melhorar, troque acao em vez de custo. */
EFEITOS.baratear = (m, { de, outra, n }) => {
  const copia = m.e.copias[outra];
  m.mudar(copia, 'custo', Math.max(0, copia.custo - n));
  m.fato('barateou', { quem: de, carta: outra });
};
```

## Em rede

O servidor roda a `Mesa`. O cliente manda só o comando, sem resultado. O servidor confere que `cmd.quem` é um boneco daquele jogador, porque `validar` só olha as regras, chama `fazer` e devolve os fatos a todos. Tire antes `mao` e `compra` de quem não é o dono, dentro de `fato.muda` e `fato.cartas`, e no estado que vai para quem reconecta. Um número crescente no pedido evita que o reenvio jogue duas vezes.

## Só na web

- **Aba escondida para o laço.** Ao voltar, o `dt` do primeiro quadro é enorme, e a fila toca tudo de uma vez. Para jogo de turnos, isso está certo. Só não use `setTimeout` para a vez da máquina.
- **Máquina pesada em celular:** mande `pensar` para um Web Worker com `{ dados, estado: mesa.e }` e monte lá `new Mesa(dados, estado)`. A resposta é um comando, que é JSON.
- **`Math.random()` em qualquer regra** acaba com o replay. Procure no projeto: só pode aparecer em enfeite.
