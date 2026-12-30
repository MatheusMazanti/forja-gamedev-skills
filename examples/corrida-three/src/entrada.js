// Teclado, controle e toque viram a mesma coisa: { gas, freio, direcao, mao }. O jogo não sabe de onde veio.
const TECLAS = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'freio', KeyS: 'freio', ArrowLeft: 'esquerda', KeyA: 'esquerda', ArrowRight: 'direita', KeyD: 'direita', Space: 'mao', ShiftLeft: 'mao', ShiftRight: 'mao' };

export class Entrada {
  constructor(pedir) { // pedir(ação): pausa, guincho e menu
    this.seguradas = new Set(); this.volante = 0; this.aparelho = 'teclado'; this.dedos = new Map(); this.antes = {}; this.pedir = pedir; this.tinhaControle = false;
    addEventListener('keydown', (e) => {
      if (TECLAS[e.code]) { this.seguradas.add(e.code); this.usar('teclado'); if (e.target === document.body || e.target.tagName === 'CANVAS') e.preventDefault(); }
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP') pedir('pausa'); if (e.code === 'KeyR') pedir('guincho');
      if (/^Arrow(Up|Down)$/.test(e.code)) pedir(e.code === 'ArrowUp' ? 'cima' : 'baixo');
    });
    addEventListener('keyup', (e) => this.seguradas.delete(e.code));
    addEventListener('blur', () => { this.seguradas.clear(); this.dedos.clear(); pedir('saiu'); }); // senão o carro segue acelerando sozinho
    document.addEventListener('visibilitychange', () => document.hidden && pedir('saiu'));
  }
  usar(qual) { if (qual === this.aparelho) return; this.aparelho = document.body.dataset.aparelho = qual; }

  /** Toque: o volante nasce onde o polegar esquerdo encosta; no lado direito, os dois botões. */
  ligarToque(area, volante, botoes) {
    const acha = (e) => Object.entries(botoes).find(([, b]) => { const r = b.getBoundingClientRect(), f = 14; return e.clientX > r.left - f && e.clientX < r.right + f && e.clientY > r.top - f && e.clientY < r.bottom + f; })?.[0];
    const mostrar = () => { const d = [...this.dedos.values()].find((v) => v.tipo === 'volante'); volante.classList.toggle('preso', !!d); if (d) { volante.style.left = `${d.x0}px`; volante.style.top = `${d.y0}px`; volante.style.setProperty('--vira', `${d.vira * 38}px`); } else volante.removeAttribute('style'); for (const [nome, b] of Object.entries(botoes)) b.classList.toggle('preso', [...this.dedos.values()].some((v) => v.tipo === nome)); };
    area.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; e.preventDefault(); this.usar('toque'); area.setPointerCapture(e.pointerId); const b = acha(e); if (b) this.dedos.set(e.pointerId, { tipo: b }); else if (e.clientX < innerWidth * 0.55) this.dedos.set(e.pointerId, { tipo: 'volante', x0: e.clientX, y0: e.clientY, vira: 0 }); else this.dedos.set(e.pointerId, { tipo: 'mao' }); mostrar(); });
    area.addEventListener('pointermove', (e) => { const d = this.dedos.get(e.pointerId); if (d?.tipo !== 'volante') return; const x = (e.clientX - d.x0) / 58; d.vira = Math.max(-1, Math.min(1, x)); if (Math.abs(x) > 1) d.x0 = e.clientX - Math.sign(x) * 58; mostrar(); }); // passou do fim do curso? o centro vem junto
    for (const fim of ['pointerup', 'pointercancel']) area.addEventListener(fim, (e) => { this.dedos.delete(e.pointerId); mostrar(); });
  }

  /** Uma vez por quadro. */
  ler(dt) {
    const tem = (acao) => [...this.seguradas].some((c) => TECLAS[c] === acao), quer = (tem('direita') ? 1 : 0) - (tem('esquerda') ? 1 : 0);
    const passo = (quer && Math.sign(quer) === (Math.sign(this.volante) || quer) ? 4.2 : 8) * dt; this.volante += Math.max(-passo, Math.min(passo, quer - this.volante)); // tecla é tudo ou nada: o volante enche e esvazia aos poucos
    const c = { gas: tem('gas') ? 1 : 0, freio: tem('freio') ? 1 : 0, direcao: this.volante, mao: tem('mao') };
    if (this.aparelho === 'toque') { const d = [...this.dedos.values()], v = d.find((x) => x.tipo === 'volante'); c.freio = d.some((x) => x.tipo === 'freio') ? 1 : 0; c.gas = 1 - c.freio; c.mao = d.some((x) => x.tipo === 'mao'); c.direcao = v ? Math.sign(v.vira) * Math.abs(v.vira) ** 1.3 : 0; }
    let g = null; try { g = [...navigator.getGamepads()].find((x) => x?.connected); } catch { /* iframe sem permissão */ }
    if (!g && this.tinhaControle) this.pedir('saiu'); this.tinhaControle = !!g;
    if (g) {
      const b = (i) => g.buttons[i]?.value ?? 0, eixo = g.axes[0] ?? 0, x = b(15) - b(14) || (Math.abs(eixo) < 0.15 ? 0 : Math.sign(eixo) * ((Math.abs(eixo) - 0.15) / 0.85) ** 1.4), y = b(12) ? -1 : b(13) ? 1 : Math.abs(g.axes[1] ?? 0) > 0.6 ? Math.sign(g.axes[1]) : 0;
      if (x || y || g.buttons.some((q) => q.pressed)) this.usar('controle');
      if (this.aparelho === 'controle') Object.assign(c, { gas: Math.max(b(7), b(3)), freio: Math.max(b(6), b(1)), direcao: x, mao: b(0) > 0.5 || b(5) > 0.5 || b(2) > 0.5 });
      const agora = { pausa: b(9) > 0.5, confirma: b(0) > 0.5, cima: y < 0, baixo: y > 0, guincho: b(8) > 0.5 }; for (const [k, v] of Object.entries(agora)) if (v && !this.antes[k]) this.pedir(k); this.antes = agora;
    }
    return c;
  }
}
