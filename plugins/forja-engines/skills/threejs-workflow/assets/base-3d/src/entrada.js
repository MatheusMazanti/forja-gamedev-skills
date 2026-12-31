// Teclado e toque viram a mesma intenção: { x, y, acao }. x e y vão de -1 a 1, e acao vale por um aperto só.
const RUMOS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
const CURSO = 40;                                      // pixels de CSS que o dedo anda até a velocidade máxima

export class Entrada {
  teclas = new Set(); dedo = null; apertou = false;

  /** area: o canvas. O lado esquerdo é um direcional que nasce onde o dedo pousa; o direito é o botão. */
  constructor(area) {
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.code === 'Space' && e.target.closest?.('button'))) return;   // o espaço no botão é do botão
      if (e.code in RUMOS || e.code === 'Space') e.preventDefault();                                            // senão a página do portal rola
      this.teclas.add(e.code);
      if (e.code === 'Space' && !e.repeat) this.apertou = true;                                                 // é um evento: o toque curto não se perde entre dois passos
    });
    addEventListener('keyup', (e) => this.teclas.delete(e.code));
    addEventListener('blur', () => this.soltar());                                                              // fora da janela, o keyup não chega: o herói andaria sozinho
    area.addEventListener('pointerdown', (e) => {
      if (e.clientX < innerWidth / 2 && !this.dedo) this.dedo = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 }; else this.apertou = true;
    });
    addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.dedo?.id) return;
      const dx = e.clientX - this.dedo.x0, dy = e.clientY - this.dedo.y0, k = 1 / Math.max(CURSO, Math.hypot(dx, dy));
      this.dedo.x = dx * k; this.dedo.y = dy * k;
    });
    for (const fim of ['pointerup', 'pointercancel']) addEventListener(fim, (e) => { if (e.pointerId === this.dedo?.id) this.dedo = null; });
  }
  soltar() { this.teclas.clear(); this.dedo = null; this.apertou = false; }

  /** Uma vez por passo da simulação. Responder acao gasta o aperto. */
  ler() {
    let { x, y } = this.dedo ?? { x: 0, y: 0 };
    for (const t of this.teclas) if (t in RUMOS) { x += RUMOS[t][0]; y += RUMOS[t][1]; }
    const m = Math.max(1, Math.hypot(x, y)), acao = this.apertou;                                               // na diagonal, a velocidade é a mesma
    this.apertou = false;
    return { x: x / m, y: y / m, acao };
  }
}
