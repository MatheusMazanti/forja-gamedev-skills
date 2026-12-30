#!/usr/bin/env node
// Animação quadro a quadro para web: corte da folha, relógio, estados e desenho pela âncora. Sem dependências; y cresce para baixo.
// Uso: import { lerAseprite, Animador, desenhar } from './sprite.mjs'        node sprite.mjs --teste

// trecho: grade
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
// fim: grade

// trecho: aseprite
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
// fim: aseprite

// trecho: animador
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
// fim: animador

// trecho: escolha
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
// fim: escolha

// trecho: desenhar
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
// fim: desenhar

function teste() {
  const exigir = (ok, caso, detalhe = '') => { if (!ok) throw new Error(`${caso} ${detalhe}`); };
  const igual = (a, b, caso) => exigir(JSON.stringify(a) === JSON.stringify(b), caso, `${JSON.stringify(a)} no lugar de ${JSON.stringify(b)}`);
  const falha = (f) => { try { f(); } catch (e) { return e.message; } return ''; };
  const q = (...ms) => ms.map((m) => ({ ms: m }));

  // Corte
  const g = cortarGrade(4 + 3 * 32 + 2 * 2, 4 + 2 * 24 + 2, { w: 32, h: 24, margem: 2, espaco: 2 });
  igual([g.length, g[1].x, g[4].x, g[4].y], [6, 36, 36, 28], 'a grade ignora a margem ou o espaço');
  igual(cortarGrade(3 * 33, 24, { w: 32, h: 24, espaco: 1 }).length, 3, 'a grade recusa folha com espaço depois do último quadro');
  exigir(/não fecha/.test(falha(() => cortarGrade(100, 24, { w: 32, h: 24 }))), 'folha que não fecha passou calada');

  // Aseprite: dois formatos, recorte, tags e eventos
  const quadro = (x, ms) => ({ frame: { x, y: 0, w: 10, h: 20 }, rotated: false, trimmed: true, spriteSourceSize: { x: 3, y: 4, w: 10, h: 20 }, sourceSize: { w: 32, h: 24 }, duration: ms });
  const meta = { size: { w: 40, h: 20 }, frameTags: [{ name: 'ir', from: 0, to: 3, direction: 'pingpong' }, { name: 'golpe', from: 1, to: 3, direction: 'reverse', repeat: '1' }],
    layers: [{ name: 'grupo' }, { name: 'corpo', cels: [{ frame: 2, data: 'golpe' }] }], slices: [{ name: 'pe', keys: [{ frame: 0, bounds: { x: 12, y: 20, w: 8, h: 4 }, pivot: { x: 4, y: 4 } }] }] };
  const lista = [0, 10, 20, 30].map((x, i) => quadro(x, 50 + i * 10)), a = lerAseprite({ frames: lista, meta });
  igual(a, lerAseprite({ frames: Object.fromEntries(lista.map((f, i) => [`heroi ${i}.aseprite`, f])), meta }), 'json-hash e json-array dão resultados diferentes');
  igual(a.animacoes.ir.quadros.map((f) => f.x), [0, 10, 20, 30, 20, 10], 'o vaivém repete as pontas');
  igual(a.animacoes.golpe.quadros.map((f) => f.ms), [80, 70, 60], 'a tag ao contrário perdeu a ordem ou a duração');
  igual([a.animacoes.golpe.repete, a.animacoes.golpe.eventos, a.animacoes.ir.eventos], [false, { 1: ['golpe'] }, { 2: ['golpe'], 4: ['golpe'] }], 'o evento do cel saiu do quadro dele');
  const tocada = (tag, cels = []) => lerAseprite({ frames: lista, meta: { frameTags: [{ name: 't', from: 0, to: 3, ...tag }], layers: [{ name: 'corpo', cels }] } }).animacoes.t;
  igual(['1', '2', '3'].map((repeat) => tocada({ direction: 'pingpong', repeat }).quadros.map((f) => f.x / 10).join('')), ['0123', '0123210', '0123210123'], 'o Repeat do vaivém não conta as idas e as voltas');
  igual(tocada({ direction: 'pingpong_reverse', repeat: '1' }).quadros.map((f) => f.x / 10), [3, 2, 1, 0], 'o vaivém ao contrário com Repeat 1 deu a volta');
  igual(tocada({ direction: 'forward', repeat: '2' }).quadros.length, 8, 'Repeat 2 tocou uma vez só');
  igual(tocada({ direction: 'forward' }, [1, 2, 3].map((frame) => ({ frame, data: 'golpe' }))).eventos, { 1: ['golpe'] }, 'o cel ligado repetiu o golpe');
  igual([a.ancora, a.animacoes.ir.quadros[0].ox], [{ x: 16, y: 24 }, 3], 'a âncora ou o recorte se perderam');

  igual(lerAseprite({ frames: lista, meta: {} }), { animacoes: {} }, 'JSON sem tags, camadas e slices quebrou a leitura');

  // Relógio
  const clipes = () => ({ parado: { quadros: q(200, 200) }, correr: { quadros: q(80, 80, 80, 80, 80, 80), eventos: { 1: 'passo', 4: 'passo' } },
    golpe: { quadros: q(100, 50, 50, 150), prioridade: 1, eventos: { 0: 'voz', 1: 'liga', 2: 'desliga' } }, acenar: { quadros: q(90) }, dano: { quadros: q(150), prioridade: 2 }, morte: { quadros: q(100, 100), prioridade: 3, fica: true } });
  for (const hz of [10, 30, 60, 144, 240]) {
    const n = new Animador(clipes(), 'correr');
    let passos = 0;
    for (let i = 0; i < hz * 48; i++) passos += n.avancar(1 / hz).length;
    exigir(Math.abs(passos - 200) <= 1, 'a velocidade da animação muda com o FPS', `a ${hz} Hz: ${passos} passos em 48 s, e não 200`);
  }
  // O jeito comum: zerar o cronômetro e olhar o quadro atual. É o número que o texto cita.
  const ingenuo = (hz) => { let t = 0, i = 0, voltas = 0; for (let k = 0; k < hz * 48; k++) { t += 1 / hz; if (t >= 0.08) { t = 0; if (++i === 6) { i = 0; voltas++; } } } return voltas / 100; };
  console.log(`cronômetro zerado, quadro de 80 ms: ${[30, 60, 144].map((hz) => `${Math.round(ingenuo(hz) * 100)}% da velocidade a ${hz} Hz`).join(', ')}`);
  const lento = new Animador(clipes(), 'parado');
  lento.agir('golpe');
  igual(lento.avancar(0.45), ['voz', 'liga', 'desliga', 'fim:golpe'], 'um quadro lento pulou o evento');
  igual([lento.nome, Math.round(lento.tempo)], ['parado', 100], 'a volta do golpe perdeu tempo');
  const justo = new Animador(clipes(), 'parado'), quando = [];
  justo.agir('golpe');
  for (let k = 1; k <= 24; k++) for (const e of justo.avancar(1 / 60)) quando.push([e, k]);
  igual(quando, [['voz', 1], ['liga', 6], ['desliga', 9], ['fim:golpe', 21]], 'o evento caiu no quadro errado da tela');
  const dormiu = new Animador(clipes(), 'correr');
  exigir(dormiu.avancar(60).length <= 4, 'a aba que dormiu volta com uma rajada de passos');
  dormiu.agir('golpe');
  igual(dormiu.avancar(60).filter((e) => e !== 'passo'), ['voz', 'liga', 'desliga', 'fim:golpe'], 'a aba que dormiu perdeu o golpe');
  dormiu.agir('golpe');
  exigir(dormiu.avancar(60).length <= 8, 'a aba que dormiu no golpe volta com uma rajada de passos');

  exigir(/correr: quadro sem duração/.test(falha(() => new Animador({ correr: { quadros: q(80, 0) } }, 'correr'))), 'quadro de 0 ms passou, e travaria o jogo');

  // Estados
  const n = new Animador(clipes(), 'parado');
  n.base('correr'); n.avancar(0.1); n.base('correr');
  igual([n.nome, n.i], ['correr', 1], 'pedir a mesma animação de novo recomeçou do zero');
  n.agir('acenar');
  exigir(n.agir('golpe') && !n.agir('golpe'), 'apertar de novo recomeçou o golpe'); // acenar não tem prioridade: vale 0
  n.avancar(0);
  n.avancar(0.11); n.base('parado');
  igual([n.nome, n.i], ['golpe', 1], 'a base cortou o golpe');
  n.agir('dano');
  igual([n.avancar(0.01), n.agir('golpe')], [['fim:golpe'], false], 'o dano cortou o golpe sem avisar o fim');
  igual([n.avancar(0.15), n.nome], [['fim:dano'], 'parado'], 'a ação não voltou para a base atual');
  n.agir('morte');
  igual([n.avancar(9), n.avancar(9), n.nome, n.i], [['fim:morte'], [], 'morte', 1], 'a morte não ficou no último quadro');
  const salto = new Animador({ ...clipes(), pular: { quadros: q(60, 60), repete: false } }, 'pular');
  igual([salto.avancar(1), salto.i, salto.avancar(1), salto.i], [[], 1, [], 1], 'a pose do pulo não segurou o último quadro');
  const r = new Animador(clipes(), 'correr');
  r.base('correr', 2); r.avancar(0.08);
  igual(r.i, 2, 'o ritmo não acelera a passada');
  r.agir('golpe'); r.avancar(0.1);
  igual(r.i, 1, 'o golpe herdou o ritmo da corrida');
  const escolha = criarEscolha(), chao = { noChao: true, vx: 90, vy: 0 }, ar = { noChao: false, vx: 90, vy: 30 };
  igual([[chao, 0.02], [ar, 0.06], [chao, 0.02], [ar, 0.06], [ar, 0.06], [{ ...ar, vy: -9 }, 0.02], [{ ...chao, vx: 3 }, 0.02]].map(([c, dt]) => escolha(c, dt)),
    ['correr', 'correr', 'correr', 'correr', 'cair', 'pular', 'parado'], 'um degrau piscou a queda, ou a base foi mal escolhida');

  // Âncora: o ponto do pé cai no mesmo lugar, virado ou não, com recorte e com o corpo achatado
  const pe = { x: 16, y: 24 }, recorte = { x: 0, y: 0, w: 10, h: 20, ox: 12, oy: 4 };
  igual([encaixar(recorte, pe, 100, 50), encaixar(recorte, pe, 100, 50, { espelhado: true })], [{ x: 96, y: 30, w: 10, h: 20 }, { x: 94, y: 30, w: 10, h: 20 }], 'espelhar deslocou o pé');
  for (const x of [100, 100.3, 100.5, 100.8]) {
    const meio = { x: 15.5, y: 24 }, inteiro = { w: 31, h: 24, ox: 0, oy: 0 }; // largura ímpar: o pé é uma coluna, e não uma linha entre duas
    igual(encaixar(inteiro, meio, x, 50).x, encaixar(inteiro, meio, x, 50, { espelhado: true }).x, 'com largura ímpar, virar anda um pixel');
  }
  const chato = encaixar(recorte, pe, 100.4, 50, { escalaX: 1.25, escalaY: 0.8 });
  exigir(chato.y + chato.h === 50 && Object.values(chato).every(Number.isInteger), 'achatar tirou o pé do chão ou partiu o pixel', JSON.stringify(chato));
  // Desenho: simula a matriz do canvas e vê onde caem a borda esquerda e a direita do recorte
  for (const espelhado of [false, true]) {
    let m = [1, 0], onde;
    const tela = { save() {}, restore() { m = [1, 0]; }, translate(x) { m[1] += m[0] * x; }, scale(s) { m[0] *= s; }, drawImage(_, sx, sy, sw, sh, x, y, w) { onde = [m[1] + m[0] * x, m[1] + m[0] * (x + w)]; } };
    desenhar(tela, null, recorte, pe, 100, 50, { espelhado });
    igual(onde, espelhado ? [104, 94] : [96, 106], 'o desenho espelhado caiu fora do lugar');
  }
  console.log('ok');
}

const argv = globalThis.process?.argv ?? []; // no navegador não há process
if (argv[1]?.endsWith('sprite.mjs')) {
  if (argv.includes('--teste')) teste();
  else console.log('Módulo para importar. Autoteste: node sprite.mjs --teste');
}
