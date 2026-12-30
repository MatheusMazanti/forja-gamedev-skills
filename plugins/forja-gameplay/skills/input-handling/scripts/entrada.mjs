#!/usr/bin/env node
// Teclado e analógico no navegador para jogo com passo fixo: toque curto não se perde, e um aperto vale uma ação.   Uso: node entrada.mjs --teste

// trecho: entrada
export class Entrada {
  constructor(guardar = 7) { Object.assign(this, { guardar, agora: 0, seguradas: new Set(), apertos: new Map() }); }   // 7 passos são 0,12 s a 60 por segundo
  ligar(janela) {
    janela.addEventListener('keydown', (e) => { if (!e.repeat) { this.seguradas.add(e.code); this.apertos.set(e.code, this.agora); } });
    janela.addEventListener('keyup', (e) => this.seguradas.delete(e.code));
    janela.addEventListener('blur', () => { this.seguradas.clear(); this.apertos.clear(); });   // senão o personagem anda sozinho ao voltar
    return this;
  }
  /** Pergunte só quando a ação puder acontecer: responder "sim" gasta o aperto. */
  consumir(cod) {
    const sim = this.agora - (this.apertos.get(cod) ?? -Infinity) < this.guardar;
    if (sim) this.apertos.delete(cod);
    return sim;
  }
  fimDoPasso() { this.agora++; }
}

export function analogico(g) {                                // navigator.getGamepads()[i], lido a cada quadro
  const [x, y] = g.axes, m = Math.hypot(x, y), k = m < 0.2 ? 0 : Math.min(1, (m - 0.2) / 0.8) / m;
  return [x * k, y * k];
}
// fim: entrada

function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); }, janela = new EventTarget();
  const tecla = (tipo, code = 'Space', repeat = false) => janela.dispatchEvent(Object.assign(new Event(tipo), { code, repeat }));
  const entrada = new Entrada().ligar(janela);
  /** Conta as ações de alguns passos; o personagem só pode agir a partir do passo `livre`. */
  const passos = (n, livre = 0) => { let acoes = 0; for (let k = 0; k < n; k++) { if (k >= livre && entrada.consumir('Space')) acoes++; entrada.fimDoPasso(); } return acoes; };
  let n = 0; tecla('keydown'); n = passos(20); certo(n === 1, `um aperto valeu ${n} ações`);
  tecla('keydown', 'Space', true); certo(passos(20) === 0, 'segurar a tecla repetiu a ação'); tecla('keyup');
  tecla('keydown'); tecla('keyup'); n = passos(20, 6); certo(n === 1, `o toque curto, 6 passos antes de poder agir, valeu ${n} ações`);
  certo(entrada.seguradas.size === 0, 'soltar a tecla não a tirou das seguradas');
  tecla('keydown'); tecla('keyup'); certo(passos(20, 7) === 0, 'o aperto de 7 passos antes não pode valer');
  tecla('keydown'); tecla('keydown', 'KeyD'); janela.dispatchEvent(new Event('blur')); certo(entrada.seguradas.size === 0 && passos(5) === 0, 'perder o foco deixou tecla presa');
  const perto = ([x, y], a, b) => Math.hypot(x - a, y - b) < 1e-9, ler = (...axes) => analogico({ axes });
  certo(perto(ler(0.12, 0), 0, 0) && perto(ler(0.6, 0), 0.5, 0) && perto(ler(0, -1), 0, -1), 'zona morta ou reescala errada');
  certo(Math.abs(Math.hypot(...ler(1, 1)) - 1) < 1e-9, 'a diagonal ficou mais rápida');
  console.log('ok: um aperto vale uma ação, toque curto não se perde, foco e diagonal conferidos');
}
const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv[1]?.endsWith('entrada.mjs')) { // só quando este arquivo é o comando, e não quando o jogo o importa
  if (argv.includes('--teste')) testar(); else console.log('node entrada.mjs --teste');
}
