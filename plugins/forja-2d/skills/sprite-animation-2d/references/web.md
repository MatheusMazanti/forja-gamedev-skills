# Sprite animation 2D na web

**Prova:** executado em Node, em `scripts/sprite.mjs --teste` (relógio de 10 a 240 Hz, eventos, estados, corte e âncora), e no Chromium, com Canvas 2D.

Copie [scripts/sprite.mjs](../scripts/sprite.mjs) para o projeto. O relógio e os estados não desenham nada: servem com Canvas, Phaser, PixiJS ou three.js. `y` cresce para baixo.

## Cortar a folha

Folha em grade. Se a conta não fecha, ela falha na hora, em vez de cortar torto:

```js scripts/sprite.mjs#grade
/** Corta uma folha em grade. margem: borda em volta da folha; espaco: vão entre os quadros. Devolve os quadros linha por linha. */
export function cortarGrade(largura, altura, { w, h, margem = 0, espaco = 0, ms = 100 }) {
  const quantos = (total, lado) => {
    const util = total - 2 * margem, n = Math.floor((util + espaco) / (lado + espaco)), sobra = util - n * (lado + espaco) + espaco;
    if (n < 1 || (sobra && sobra !== espaco)) throw new Error(`a grade não fecha: em ${total} px cabem ${n} quadros de ${lado} e sobram ${sobra}. Confira tamanho, margem e espaço`);
    return n;
  };
  const colunas = quantos(largura, w), linhas = quantos(altura, h);
  return Array.from({ length: colunas * linhas }, (_, i) => ({
    x: margem + (i % colunas) * (w + espaco), y: margem + Math.floor(i / colunas) * (h + espaco), w, h, ox: 0, oy: 0, ms,
  }));
}
```

JSON do Aseprite, com tags, durações, eventos e âncora:

```js scripts/sprite.mjs#aseprite
/** Lê o JSON do Aseprite (json-hash ou json-array) e devolve { animacoes: { tag: { quadros, repete, eventos } }, ancora }.
 *  ox e oy dizem onde o recorte fica no quadro inteiro: sem eles, folha exportada com --trim treme. */
export function lerAseprite(json) {
  const lidos = Object.values(json.frames).map(({ frame: f, spriteSourceSize: s, duration }) => ({ x: f.x, y: f.y, w: f.w, h: f.h, ox: s.x, oy: s.y, ms: duration }));
  const nomes = {}; // User Data de cada cel, exportado com --list-layers: o evento anda junto com o desenho
  for (const camada of json.meta.layers ?? []) for (const c of camada.cels ?? []) if (c.data) (nomes[c.frame] ??= []).push(c.data);
  const animacoes = {};
  for (const t of json.meta.frameTags ?? []) {
    const ida = Array.from({ length: t.to - t.from + 1 }, (_, i) => t.from + i), vaivem = /^pingpong/.test(t.direction);
    if (/reverse$/.test(t.direction)) ida.reverse();
    const ordem = [...ida], volta = [...ida].reverse();
    if (vaivem && !t.repeat) ordem.push(...volta.slice(1, -1)); // as pontas não se repetem
    for (let k = 1; k < t.repeat; k++) ordem.push(...(vaivem ? (k % 2 ? volta : ida).slice(1) : ida)); // Repeat 1 no vaivém é só a ida
    const novos = (k) => (nomes[ordem[k]] ?? []).filter((n) => !nomes[ordem[k - 1]]?.includes(n)); // cel ligado leva o mesmo texto a todo quadro que segura: vale o primeiro
    animacoes[t.name] = { quadros: ordem.map((i) => lidos[i]), repete: !t.repeat, eventos: Object.fromEntries(ordem.map((_, k) => [k, novos(k)]).filter(([, n]) => n.length)) };
  }
  const k = json.meta.slices?.find((s) => s.name === 'pe')?.keys[0]; // o pivô é contado a partir do canto da slice
  return { animacoes, ancora: k?.pivot && { x: k.bounds.x + k.pivot.x, y: k.bounds.y + k.pivot.y } };
}
```

## Relógio e estados

```js scripts/sprite.mjs#animador
/** animacoes: { nome: { quadros: [{ ms }], repete, prioridade, fica, eventos: { indice: 'nome' } } }. Só `quadros` é obrigatório. */
export class Animador {
  constructor(animacoes, inicial) {
    for (const [n, a] of Object.entries(animacoes)) if (!a.quadros.length || a.quadros.some((q) => !(q.ms > 0))) throw new Error(`${n}: quadro sem duração trava o jogo em um laço sem fim`);
    Object.assign(this, { animacoes, fundo: inicial, ritmo: 1, acao: null, avisos: [] });
    this.#tocar(inicial);
  }
  get quadro() { return this.animacoes[this.nome].quadros[this.i]; }

  /** O que o corpo está fazendo. Chame todo passo: o mesmo nome não recomeça. ritmo acelera a passada. */
  base(nome, ritmo = 1) {
    Object.assign(this, { fundo: nome, ritmo });
    if (!this.acao && this.nome !== nome) this.#tocar(nome);
  }

  /** Golpe, dano, morte: toca uma vez por cima da base e volta sozinho. Devolve false se já toca algo de prioridade igual ou maior. */
  agir(nome) {
    const p = (n) => this.animacoes[n].prioridade ?? 0;
    if (this.acao && p(nome) <= p(this.acao)) return false;
    this.acao = nome;
    this.#tocar(nome);
    return true;
  }

  /** Avança dt segundos e devolve os eventos de TODOS os quadros por que passou, na ordem, e `fim:nome` de cada ação que acabou ou foi cortada. */
  avancar(dt) {
    this.tempo += dt * 1000 * (this.acao ? 1 : this.ritmo);
    this.#semRajada();
    while (this.tempo >= this.quadro.ms - 1e-6) { // a folga absorve o arredondamento de 6 × 1/60 s
      const { quadros, repete, fica } = this.animacoes[this.nome], sobra = this.tempo - this.quadro.ms;
      if (this.i < quadros.length - 1) this.i++;
      else if (!this.acao && repete !== false) this.i = 0;
      else if (this.acao && !fica) { this.acao = null; this.#tocar(this.fundo); this.tempo = sobra; this.#semRajada(); continue; }
      else { // pulo, queda e morte seguram o último quadro
        if (this.cortavel) this.#avisar(`fim:${this.nome}`);
        Object.assign(this, { tempo: 0, cortavel: false });
        break;
      }
      this.tempo = sobra; // guardar a sobra é o que mantém a velocidade igual em qualquer FPS
      this.#avisar(this.animacoes[this.nome].eventos?.[this.i]);
    }
    return this.avisos.splice(0);
  }

  /** Aba que dormiu: a base dá no máximo uma volta de passos. Vale também para o que sobra de um golpe. */
  #semRajada() {
    const total = this.animacoes[this.nome].quadros.reduce((s, q) => s + q.ms, 0);
    if (!this.acao && this.tempo > 2 * total) this.tempo = total + this.tempo % total;
  }
  #avisar(nomes) { this.avisos.push(...[nomes ?? []].flat()); }
  #tocar(nome) {
    if (this.cortavel) this.#avisar(`fim:${this.nome}`); // também quando o dano corta o golpe: é aqui que a hitbox desliga
    Object.assign(this, { nome, i: 0, tempo: 0, cortavel: this.acao === nome });
    this.#avisar(this.animacoes[nome].eventos?.[0]);
  }
}
```

```js scripts/sprite.mjs#escolha
/** Escolhe a animação de base pelo corpo, não pela tecla. A folga evita piscar "cair" em degrau e rampa. */
export function criarEscolha({ andaAcimaDe = 10, folga = 0.08 } = {}) {
  let noAr = 0;
  return ({ noChao, vx, vy }, dt) => {
    noAr = noChao ? 0 : noAr + dt;
    if (!noChao && vy < 0) return 'pular';
    if (noAr > folga) return 'cair';
    return Math.abs(vx) > andaAcimaDe ? 'correr' : 'parado';
  };
}
```

## Desenhar pela âncora

```js scripts/sprite.mjs#desenhar
/** Onde o recorte cai na tela com a âncora (o pé) cravada em (x, y), espelhado ou achatado. Cada borda é arredondada: o pixel não se parte. */
export function encaixar(q, ancora, x, y, { espelhado = false, escalaX = 1, escalaY = 1 } = {}) {
  const lado = (px) => Math.round(x + (espelhado ? -1 : 1) * (px - ancora.x) * escalaX), alto = (px) => Math.round(y + (px - ancora.y) * escalaY);
  const a = lado(q.ox), b = lado(q.ox + q.w), topo = alto(q.oy);
  return { x: Math.min(a, b), y: topo, w: Math.abs(b - a), h: alto(q.oy + q.h) - topo };
}

export function desenhar(g, imagem, q, ancora, x, y, opcoes = {}) {
  const r = encaixar(q, ancora, x, y, opcoes);
  g.save();
  if (opcoes.espelhado) { g.translate(2 * r.x + r.w, 0); g.scale(-1, 1); } // vira em torno do próprio retângulo, que já está no lugar
  g.drawImage(imagem, q.x, q.y, q.w, q.h, r.x, r.y, r.w, r.h);
  g.restore();
}
```

Para achatar no pouso: `desenhar(g, folha, q, ancora, x, y, { escalaX: 1.2, escalaY: 0.8 })`. O pé continua no lugar.

## No laço do jogo

Não executado aqui: depende do seu jogo. `atualizar` roda no passo fixo, e `pintar`, a cada quadro da tela.

```js
const { animacoes, ancora } = lerAseprite(await (await fetch('heroi.json')).json());
Object.assign(animacoes.golpe, { prioridade: 1 }); Object.assign(animacoes.morte, { prioridade: 3, fica: true }); animacoes.pular.repete = false;
const anim = new Animador(animacoes, 'parado'), escolher = criarEscolha();

function atualizar(dt) {
  if (heroi.vx) heroi.virado = heroi.vx < 0;
  if (apertouGolpe) anim.agir('golpe');
  const nome = escolher(heroi, dt); // heroi: { noChao, vx, vy }
  anim.base(nome, nome === 'correr' ? Math.min(1.6, Math.max(0.6, Math.abs(heroi.vx) / 96)) : 1); // 96 px/s: a velocidade em que o pé não desliza
  for (const e of anim.avancar(dt)) {
    if (e === 'golpe') for (const alvo of quemEstaNoAlcance(heroi)) alvo.apanhar();
    if (e === 'fim:golpe') heroi.podeGolpear = true;
    if (e === 'passo') tocarSom('passo');
  }
}
const pintar = (g) => { g.imageSmoothingEnabled = false; desenhar(g, folha, anim.quadro, ancora, heroi.x, heroi.y, { espelhado: heroi.virado }); };
```

## Só na web

- **Canvas também vaza.** Com suavização ligada e escala quebrada, `drawImage` mistura a cor que está ao lado do recorte na folha: medimos 34 pixels da cor do vizinho em um quadro de 16 px ampliado 2,37×, e nenhum na folha com borda repetida. `folha.mjs --extrudar` cria essa borda.
- **`scale(-1, 1)` vira o desenho em torno do zero do canvas**, e não do personagem. É por isso que `desenhar` calcula o retângulo já virado antes de trocar o sinal.
- **Aba em segundo plano** para o `requestAnimationFrame`. Na volta, chega um `dt` de vários segundos: limite-o no laço. O `Animador` já corta a rajada de passos.
- **Phaser** tem animação própria. O carregador `aseprite` pede *Item Filename* só com `{frame}`, e `createFromAseprite` cria uma animação por tag (lido no código do pacote [phaser 4.3.0](https://www.npmjs.com/package/phaser/v/4.3.0), em 30/12/2026).
- **Renasceu?** Crie outro `Animador`: a ação `fica` nunca devolve o controle à base.
