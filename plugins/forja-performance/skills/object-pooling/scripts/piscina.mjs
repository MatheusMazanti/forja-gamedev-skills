#!/usr/bin/env node
// Piscina de objetos com proteção contra os três erros clássicos, e um medidor de lixo por quadro.
// Uso: node piscina.mjs --medir   |   node piscina.mjs --teste      (no jogo, copie a classe Piscina)

export class Piscina {
  /**
   * criar(): faz um objeto novo, já inativo.
   * limpar(o): desfaz TODO o estado da vida anterior (velocidade, vida, alvo, listeners, cor...).
   */
  constructor(criar, limpar, tamanho) {
    this.criar = criar; this.limpar = limpar;
    this.livres = []; this.emUso = new Set(); this.pico = 0; this.faltas = 0;
    for (let i = 0; i < tamanho; i++) this.livres.push(criar()); // cria tudo no carregamento, não no meio da ação
  }
  pegar() {
    let o = this.livres.pop();
    if (!o) { o = this.criar(); this.faltas++; } // cresce em vez de falhar; se faltas > 0, aumente o tamanho
    this.emUso.add(o);
    this.pico = Math.max(this.pico, this.emUso.size);
    return o;
  }
  devolver(o) {
    if (!this.emUso.delete(o)) throw new Error('devolvido duas vezes, ou não é desta piscina'); // guardado em dobro, o mesmo objeto sairia para dois donos
    this.limpar(o);
    this.livres.push(o);
  }
}

const novo = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, vida: 0, alvo: null, rastro: new Float32Array(24) });
const zerar = (o) => { o.x = o.y = o.z = o.vx = o.vy = o.vz = o.vida = 0; o.alvo = null; o.rastro.fill(0); };

function simular(quadros, porQuadro, pegar, devolver) {
  const vivos = [], t = [];
  for (let q = 0; q < quadros; q++) {
    const a = performance.now();
    for (let i = 0; i < porQuadro; i++) { const f = pegar(); f.vx = i; f.vida = 30; vivos.push(f); }
    for (let i = vivos.length - 1; i >= 0; i--) { const f = vivos[i]; f.x += f.vx; if (--f.vida <= 0) { vivos[i] = vivos[vivos.length - 1]; vivos.pop(); devolver(f); } }
    t.push(performance.now() - a);
  }
  return t.sort((a, b) => a - b);
}

async function testar() {
  const exigir = (ok, caso) => { if (!ok) throw new Error(caso); };
  // trecho: uso
  const faiscas = new Piscina(
    () => ({ x: 0, y: 0, vx: 0, vy: 0, vida: 0, alvo: null }),       // criar
    (f) => { f.x = f.y = f.vx = f.vy = f.vida = 0; f.alvo = null; }, // limpar tudo
    300);
  const f = faiscas.pegar();
  // fim: uso
  f.vida = 9; f.alvo = {};
  // trecho: uso
  // ...quando a vida acaba:
  faiscas.devolver(f); // depois disto, ninguém mais pode guardar referência a f
  // fim: uso
  const g = faiscas.pegar();
  exigir(g === f, 'reaproveita o objeto devolvido');
  exigir(g.vida === 0 && g.alvo === null, 'o objeto volta sem o estado da vida anterior');
  faiscas.devolver(g);
  const recusa = (o) => { try { faiscas.devolver(o); return false; } catch { return true; } };
  exigir(recusa(g) && recusa({}) && faiscas.livres.filter((o) => o === g).length === 1, 'recusa devolução em dobro e objeto de fora');

  let criados = 0; const q = new Piscina(() => { criados++; return novo(); }, zerar, 300);
  exigir(criados === 300, `cria tudo no carregamento: ${criados}`);
  const p = new Piscina(novo, zerar, 2); for (let i = 0; i < 3; i++) p.pegar();
  exigir(p.faltas === 1 && p.pico === 3, `cresce quando falta e conta o pico: ${p.faltas} faltas, pico ${p.pico}`);
  simular(500, 10, () => q.pegar(), (o) => q.devolver(o));
  exigir(criados === 300 && q.pico === 300 && !q.faltas, `10 por quadro que vivem 30 quadros cabem em 300: criou ${criados}, pico ${q.pico}`);

  // No jogo, este arquivo é importado pelo navegador, que não tem process.
  const { execFileSync } = await import('node:child_process');
  let noNavegador; try { noNavegador = String(execFileSync(process.execPath, ['--input-type=module', '-e', `const { log } = console; delete globalThis.process; const { Piscina } = await import(${JSON.stringify(import.meta.url)}); log(new Piscina(() => ({}), () => {}, 5).livres.length);`], { stdio: ['ignore', 'pipe', 'pipe'] })).trim(); } catch (e) { noNavegador = String(e.stderr).trim().split('\n').find((l) => /Error/.test(l)); }
  exigir(noNavegador === '5', `abre no navegador, onde não existe process: ${noNavegador}`);
  console.log('ok: 5.000 faíscas com 300 objetos, nenhum criado em jogo');
}

const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv.includes('--teste')) await testar();
else if (argv.includes('--medir')) {
  const { PerformanceObserver } = await import('node:perf_hooks');
  let coletas = 0, ms = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) { coletas++; ms += e.duration; } }).observe({ entryTypes: ['gc'] });
  const rodar = async (nome, pegar, devolver) => { coletas = 0; ms = 0; const t = simular(3000, 400, pegar, devolver); await new Promise((r) => setTimeout(r, 50)); console.log(`${nome.padEnd(14)} coletas de lixo: ${String(coletas).padStart(4)}  tempo em coleta: ${ms.toFixed(0).padStart(4)} ms  pior quadro: ${t.at(-1).toFixed(2)} ms`); };
  await rodar('criar e soltar', novo, () => {});
  const p = new Piscina(novo, zerar, 13000);
  await rodar('com piscina', () => p.pegar(), (o) => p.devolver(o));
} else if (argv[1]?.endsWith('piscina.mjs')) console.log('node piscina.mjs --medir | --teste');
