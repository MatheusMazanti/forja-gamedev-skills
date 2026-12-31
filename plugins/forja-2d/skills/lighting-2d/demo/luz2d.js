// trecho: luz2d
/**
 * Escurece a cena e acende as luzes. Chame depois de desenhar o jogo e antes do HUD, que precisa ficar de fora.
 * luzes: [{ x, y, alcance, cor }], paredes: [{ x, y, w, h }], na unidade em que ctx está desenhando: com a câmera e o zoom ligados, são as do mundo.
 * Luz dentro de uma parede não ilumina nada.
 */
export function criarLuz2D(tela, { noite = '#38426b', escala = 0.5 } = {}) {
  const novo = () => document.createElement('canvas').getContext('2d');
  const soma = novo(), uma = novo();

  /** Pinta de preto a parede e o que ela esconde da luz: cada aresta é esticada para longe. */
  function sombrear(g, luz, p) {
    const cantos = [[p.x, p.y], [p.x + p.w, p.y], [p.x + p.w, p.y + p.h], [p.x, p.y + p.h]];
    const longe = ([x, y]) => {
      const d = Math.hypot(x - luz.x, y - luz.y) || 1, k = luz.alcance * 2 / d;
      return [x + (x - luz.x) * k, y + (y - luz.y) * k];
    };
    const entre = (v, a, b) => Math.max(Math.min(a, b), Math.min(v, Math.max(a, b)));
    g.fillRect(p.x, p.y, p.w, p.h);
    cantos.forEach((a, i) => {
      const b = cantos[(i + 1) % 4];
      const pe = [entre(luz.x, a[0], b[0]), entre(luz.y, a[1], b[1])]; // o ponto da aresta mais perto da luz: sem ele, um piso largo cortaria a sombra dentro do alcance
      g.beginPath();
      for (const q of [a, b, longe(b), longe(pe), longe(a)]) g.lineTo(...q);
      g.fill();
    });
  }

  return function iluminar(ctx, luzes, paredes) {
    const l = Math.ceil(tela.width * escala), a = Math.ceil(tela.height * escala); // metade da resolução: luz é suave, e isto roda todo quadro
    for (const { canvas: c } of [soma, uma]) if (c.width !== l || c.height !== a) { c.width = l; c.height = a; } // medido todo quadro: o celular gira, e a janela muda
    const m = ctx.getTransform();
    soma.globalCompositeOperation = 'source-over';
    soma.fillStyle = noite; soma.fillRect(0, 0, l, a);
    soma.globalCompositeOperation = 'lighter'; // as luzes se somam
    for (const luz of luzes) {
      uma.resetTransform(); uma.fillStyle = '#000'; uma.fillRect(0, 0, l, a);
      uma.scale(escala, escala); uma.transform(m.a, m.b, m.c, m.d, m.e, m.f); // a mesma câmera do jogo
      const brilho = uma.createRadialGradient(luz.x, luz.y, 0, luz.x, luz.y, luz.alcance);
      brilho.addColorStop(0, luz.cor); brilho.addColorStop(1, '#000');
      uma.fillStyle = brilho; uma.fillRect(luz.x - luz.alcance, luz.y - luz.alcance, luz.alcance * 2, luz.alcance * 2);
      uma.fillStyle = '#000';
      for (const p of paredes) sombrear(uma, luz, p);
      soma.drawImage(uma.canvas, 0, 0);
    }
    ctx.resetTransform();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(soma.canvas, 0, 0, tela.width, tela.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(m);
  };
}
// fim: luz2d
