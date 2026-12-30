#!/usr/bin/env node
// Laço de passo fixo com interpolação. Copie a classe para o jogo.   Uso: node passo_fixo.mjs --teste

export class PassoFixo {
  /** passo(dt) avança a simulação; desenhar(alfa) recebe a fração entre o estado anterior e o atual. */
  constructor(passo, desenhar, hz = 60, maxPassos = 5) { Object.assign(this, { passo, desenhar, dt: 1 / hz, maxPassos, acumulado: 0, descartado: 0 }); }
  /** Chame uma vez por quadro com o tempo real decorrido, em segundos. */
  quadro(decorrido) {
    this.acumulado += decorrido;
    let n = 0;
    // A folga de 1e-9 cobre o arredondamento: sem ela, a 60 FPS um terço dos quadros não daria passo e outro terço daria dois.
    while (this.acumulado >= this.dt - 1e-9 && n < this.maxPassos) { this.passo(this.dt); this.acumulado -= this.dt; n++; }
    if (this.acumulado >= this.dt) { this.descartado += this.acumulado; this.acumulado = 0; } // passou do limite: atrasar o jogo é melhor que travar
    this.desenhar(Math.max(0, this.acumulado / this.dt));
    return n;
  }
}

// trecho: uso
/** Exemplo com o three.js: malha anda a 6 m/s. tempo.escala: 1 é o normal, 0.2 é câmera lenta, 0 é pausa. */
export function iniciar({ renderer, cena, camera, malha, tempo = { escala: 1 } }) {
  const corpo = { x: 0, antes: 0 };
  const laco = new PassoFixo(
    (dt) => { corpo.antes = corpo.x; corpo.x += 6 * dt; }, // guarde o estado anterior antes de mexer
    (alfa) => { malha.position.x = corpo.antes + (corpo.x - corpo.antes) * alfa; renderer.render(cena, camera); },
  );
  let antes;
  renderer.setAnimationLoop((agora) => { // agora vem em milissegundos
    laco.quadro(((agora - (antes ?? agora)) / 1000) * tempo.escala); // a câmera lenta entra aqui, nunca no dt
    antes = agora;
  });
  return laco;
}
// fim: uso

function testar() {
  const falhas = [], certo = (c, m) => { if (!c) falhas.push(m); }, perto = (v, alvo, folga, m) => certo(Math.abs(v - alvo) <= folga, `${m}: ${v}, esperado ${alvo}`);
  // Pulo com colisão no chão: a conta mais sensível ao tamanho do passo.
  const simular = (fps, fixo) => {
    const s = { y: 0, v: 9, topo: 0 }, passo = (dt) => { s.v -= 25 * dt; s.y = Math.max(0, s.y + s.v * dt); s.topo = Math.max(s.topo, s.y); };
    const laco = new PassoFixo(passo, () => {}, 60);
    for (let i = 0; i < fps; i++) fixo ? laco.quadro(1 / fps) : passo(1 / fps);
    return s.topo;
  };
  const taxas = [30, 60, 144], variavel = taxas.map((f) => simular(f, false)), fixo = taxas.map((f) => simular(f, true));
  taxas.forEach((f, i) => { perto(fixo[i], 1.5458, 1e-4, `altura do pulo com passo fixo a ${f} FPS`); perto(variavel[i], [1.472, 1.546, 1.589][i], 0.001, `altura do pulo com passo variável a ${f} FPS`); });
  /** Roda o exemplo com um three.js de mentira por alguns segundos e devolve onde a malha apareceu e quantos passos cada quadro deu. */
  const filmar = (fps, segundos, tempo) => {
    const malha = { position: { x: 0 } }, visto = []; let quadro, desenhos = 0;
    const laco = iniciar({ renderer: { setAnimationLoop(f) { quadro = f; }, render() { desenhos++; } }, malha, tempo }), original = laco.passo, passos = []; let n = 0, dts = new Set();
    laco.passo = (dt) => { n++; dts.add(dt); original(dt); };
    for (let i = 0; i <= fps * segundos; i++) { n = 0; quadro(1234.5 + (i * 1000) / fps); passos.push(n); visto.push(malha.position.x); }
    certo(desenhos === visto.length, `a ${fps} FPS, desenhou ${desenhos} vezes em ${visto.length} quadros`); certo(dts.size <= 1, 'o tamanho do passo mudou');
    const saltos = visto.slice(20).map((v, i, a) => (i ? v - a[i - 1] : null)).slice(1);
    return { visto, passos: passos.slice(1), maior: Math.max(...saltos), menor: Math.min(...saltos) };
  };
  const m144 = filmar(144, 2); perto(m144.maior, 6 / 144, 1e-6, 'a 144 FPS o movimento desenhado não ficou uniforme, maior salto'); perto(m144.menor, 6 / 144, 1e-6, 'a 144 FPS o movimento desenhado não ficou uniforme, menor salto');
  perto(m144.visto.at(-1), 12 - 6 / 60, 1e-6, 'depois de 2 s a 6 m/s, um passo atrás da simulação, metros'); certo(m144.passos.includes(0), 'a 144 FPS deveria haver quadro sem passo');
  certo(filmar(60, 10).passos.every((n) => n === 1), 'a 60 FPS cada quadro deveria dar um passo só');
  perto(filmar(60, 10, { escala: 0.2 }).visto.at(-1), 12 - 0.1, 1e-6, 'em câmera lenta de 0,2, metros em 10 s'); perto(filmar(60, 1, { escala: 0 }).visto.at(-1), 0, 0, 'em pausa, metros');
  // Uma travada de 10 s dá só 5 passos e descarta o resto. Se cada passo custasse mais que ele mesmo, sem o limite o atraso só cresceria.
  let desenhado = null; const lento = new PassoFixo(() => {}, (alfa) => { desenhado = alfa; }); certo(lento.quadro(10) === 5 && lento.acumulado === 0 && desenhado === 0, 'uma travada de 10 s não ficou no limite de 5 passos'); perto(lento.descartado, 10 - 5 / 60, 1e-9, 'segundos descartados');
  lento.quadro(1 / 60 + 0.004); certo(lento.quadro(10) === 5, 'a segunda travada'); perto(lento.descartado, 20.004 - 10 / 60, 1e-9, 'segundos descartados nas duas travadas');
  let atraso = 0, n = 0; const pesado = new PassoFixo(() => { if (++n > 100) throw new Error('espiral'); }, () => {});
  try { for (let i = 0; i < 50; i++) { n = 0; pesado.quadro(atraso + 1 / 60); atraso = n * 0.025; } } catch { /* n já passou de 100 */ }
  certo(n === 5, `com passo de 25 ms, o jogo entrou em espiral: ${n} passos em um quadro`);
  const jogado = (fps) => { let s = 0; const l = new PassoFixo((dt) => { s += dt; }, () => {}); for (let i = 0; i < fps * 10; i++) l.quadro(1 / fps); return s; }; perto(jogado(12), 10, 1e-6, 'a 12 FPS, segundos de jogo em 10 s'); certo(jogado(10) < 9, 'a 10 FPS o jogo deveria ficar em câmera lenta');
  if (falhas.length) { console.error(falhas.map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; }
  console.log(`ok: altura do pulo com passo variável a 30/60/144 FPS: ${variavel.map((v) => v.toFixed(2)).join(' / ')}; com passo fixo: ${fixo[0].toFixed(2)} nos três`);
}
const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv[1]?.endsWith('passo_fixo.mjs')) { // só quando este arquivo é o comando, e não quando o jogo o importa
  if (argv.includes('--teste')) testar(); else console.log('node passo_fixo.mjs --teste');
}
