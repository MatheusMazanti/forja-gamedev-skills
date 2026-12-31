// Teclado, controle e toque viram a mesma coisa: { gas, freio, direcao, mao }. O jogo não sabe de onde veio.
const TECLAS = { // pela posição física: WASD continua no lugar em teclado francês
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'freio', KeyS: 'freio', ArrowLeft: 'esquerda', KeyA: 'esquerda', ArrowRight: 'direita', KeyD: 'direita', Space: 'mao', ShiftLeft: 'mao', ShiftRight: 'mao',
};
const PEDIDOS = { Escape: 'pausa', KeyP: 'pausa', KeyR: 'guincho', ArrowUp: 'cima', ArrowDown: 'baixo', ArrowLeft: 'cima', ArrowRight: 'baixo' };
const MORTA = 0.15, CURSO = 58; // zona morta do analógico, e pixels do centro ao fim do volante de toque
const prender = (v) => Math.max(-1, Math.min(1, v)), curva = (v, expoente) => Math.sign(v) * Math.abs(v) ** expoente;

export class Entrada {
  /** pedir(ação) recebe o que não é dirigir: pausa, guincho, saiu, voltou, parou, cima, baixo, confirma e aparelho. */
  constructor(pedir) {
    Object.assign(this, { pedir, seguradas: new Set(), dedos: new Map(), volante: 0, aparelho: 'teclado', antes: {}, tinhaControle: false });
    addEventListener('keydown', (e) => {
      if (TECLAS[e.code]) { this.seguradas.add(e.code); this.usar('teclado'); if (e.target === document.body) e.preventDefault(); } // espaço rolaria a página
      if (e.repeat) { if (e.code === 'Space' || e.code === 'Enter') e.preventDefault(); } // quem chega derrapando não aperta sem querer o botão que aparece
      else if (PEDIDOS[e.code]) pedir(PEDIDOS[e.code]);
    });
    addEventListener('keyup', (e) => this.seguradas.delete(e.code));
    addEventListener('blur', () => { this.seguradas.clear(); this.dedos.clear(); pedir('saiu'); }); // senão o carro segue acelerando sozinho
    addEventListener('focus', () => pedir('voltou'));
    document.addEventListener('visibilitychange', () => document.hidden && pedir('saiu'));
  }
  usar(qual) { if (qual !== this.aparelho) { this.aparelho = document.body.dataset.aparelho = qual; this.pedir('aparelho'); } }
  /** O dedo que está fazendo aquilo, se houver. */
  dedo(tipo) { return [...this.dedos.values()].find((d) => d.tipo === tipo); }

  /** Toque: o volante nasce onde o polegar esquerdo encosta. botoes: { freio, mao }, os elementos do lado direito. */
  ligarToque(area, volante, botoes) {
    const dentro = ({ clientX: x, clientY: y }, b) => { const r = b.getBoundingClientRect(), f = 14; return x > r.left - f && x < r.right + f && y > r.top - f && y < r.bottom + f; };
    const mostrar = () => {
      const d = this.dedo('volante'); volante.classList.toggle('preso', !!d); volante.style.cssText = d ? `left:${d.x0}px;top:${d.y0}px;--vira:${d.vira * 38}px` : '';
      for (const [nome, b] of Object.entries(botoes)) b.classList.toggle('preso', !!this.dedo(nome));
    };
    area.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      e.preventDefault(); this.usar('toque'); area.setPointerCapture(e.pointerId);
      const tipo = Object.keys(botoes).find((nome) => dentro(e, botoes[nome])) ?? (e.clientX < innerWidth * 0.55 ? 'volante' : 'mao');
      this.dedos.set(e.pointerId, { tipo, x0: e.clientX, y0: e.clientY, vira: 0 }); mostrar();
    });
    area.addEventListener('pointermove', (e) => {
      const d = this.dedos.get(e.pointerId); if (d?.tipo !== 'volante') return;
      const x = (e.clientX - d.x0) / CURSO; d.vira = prender(x); if (Math.abs(x) > 1) d.x0 = e.clientX - Math.sign(x) * CURSO; // passou do fim do curso: o centro vem junto
      mostrar();
    });
    for (const fim of ['pointerup', 'pointercancel']) area.addEventListener(fim, (e) => { this.dedos.delete(e.pointerId); mostrar(); });
  }

  /** Uma vez por quadro. */
  ler(dt) {
    const tem = (acao) => +[...this.seguradas].some((c) => TECLAS[c] === acao), quer = tem('direita') - tem('esquerda');
    const passo = (quer && quer * this.volante >= 0 ? 4.2 : 8) * dt; this.volante += Math.max(-passo, Math.min(passo, quer - this.volante)); // tecla é tudo ou nada: o volante enche aos poucos
    const c = { gas: tem('gas'), freio: tem('freio'), direcao: this.volante, mao: tem('mao') > 0 };
    if (this.aparelho === 'toque') Object.assign(c, { freio: +!!this.dedo('freio'), gas: +!this.dedo('freio'), mao: !!this.dedo('mao'), direcao: curva(this.dedo('volante')?.vira ?? 0, 1.3) });
    return this.lerControle(c);
  }
  lerControle(c) {
    let g; try { g = [...navigator.getGamepads()].find((x) => x?.connected); } catch { /* iframe sem permissão */ }
    if (!g && this.tinhaControle) this.pedir('parou');
    this.tinhaControle = !!g; if (!g) return c;
    const b = (i) => g.buttons[i]?.value ?? 0, [x = 0, y = 0] = g.axes, vira = b(15) - b(14) || curva(Math.sign(x) * Math.max(0, Math.abs(x) - MORTA) / (1 - MORTA), 1.4);
    if (vira || Math.abs(y) > 0.6 || g.buttons.some((q) => q.pressed)) this.usar('controle');
    const agora = { pausa: b(9) > 0.5, guincho: b(8) > 0.5, confirma: b(0) > 0.5, cima: b(12) + b(14) > 0.5 || Math.min(x, y) < -0.6, baixo: b(13) + b(15) > 0.5 || Math.max(x, y) > 0.6 };
    for (const [k, v] of Object.entries(agora)) if (v && !this.antes[k]) this.pedir(k); // só na passagem de solto para apertado
    this.antes = agora; if (this.aparelho !== 'controle') return c;
    return { gas: Math.max(b(7), b(3)), freio: Math.max(b(6), b(1)), direcao: vira, mao: Math.max(b(0), b(5), b(2)) > 0.5 };
  }
}
