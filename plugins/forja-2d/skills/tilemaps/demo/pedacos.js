// trecho: pedacos
/** Desenha um mapa de blocos em Canvas 2D. Cada pedaço de lado x lado blocos é pintado uma vez, em um canvas à parte, e depois só copiado. */
export class Pedacos {
  /** pintar(g, letra, x, y, cx, cy) pinta um bloco, em pixels do mundo. Ele pode passar um pouco da borda, como um capim. liso: false para pixel art. memoria: MB de pedaços guardados fora da tela. */
  constructor(mapa, pintar, { lado = 16, memoria = 64, liso = true } = {}) { Object.assign(this, { mapa, pintar, lado, memoria, liso, prontos: new Map(), escala: 0 }); }

  /** (camX, camY): o canto de cima à esquerda da vista, em pixels do mundo. zoom: pixels do canvas por pixel do mundo. Não importa a transformação que o ctx tinha: ela volta no fim. */
  desenhar(ctx, camX, camY, zoom) {
    const T = this.lado * this.mapa.bloco, { width, height } = ctx.canvas, escala = this.liso ? Math.ceil(zoom) : 1, antes = ctx.getTransform();
    if (escala !== this.escala) { this.escala = escala; this.prontos.clear(); }                     // a tela girou ou mudou de zoom: pinta de novo, na resolução certa
    const ultimoX = Math.floor((camX + width / zoom) / T), ultimoY = Math.floor((camY + height / zoom) / T);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = this.liso;                                                          // aqui, e não na criação: mudar o tamanho do canvas apaga este ajuste
    for (let py = Math.floor(camY / T); py <= ultimoY; py++) for (let px = Math.floor(camX / T); px <= ultimoX; px++) {
      const pedaco = this.pegar(px, py);
      if (!pedaco) continue;
      const x = Math.round((px * T - camX) * zoom), y = Math.round((py * T - camY) * zoom);         // as bordas caem em pixel inteiro, e a do vizinho é a mesma conta: não sobra fresta
      ctx.drawImage(pedaco, x, y, Math.round(((px + 1) * T - camX) * zoom) - x, Math.round(((py + 1) * T - camY) * zoom) - y);
    }
    ctx.setTransform(antes);
    const naTela = (ultimoX - Math.floor(camX / T) + 1) * (ultimoY - Math.floor(camY / T) + 1), cabem = this.memoria * 1e6 / (4 * (T * escala) ** 2);   // 4 bytes por pixel
    while (this.prontos.size > Math.max(cabem, naTela)) this.prontos.delete(this.prontos.keys().next().value);   // sai o que está há mais tempo sem uso, e nunca o que está na tela
  }
  /** O bloco (cx, cy) mudou no mapa: joga fora só os pedaços que o mostram. */
  mudou(cx, cy) { for (const y of [cy - 1, cy + 1]) for (const x of [cx - 1, cx + 1]) this.prontos.delete(`${Math.floor(x / this.lado)},${Math.floor(y / this.lado)}`); }

  pegar(px, py) {
    const chave = `${px},${py}`;
    let pedaco = this.prontos.get(chave);
    if (pedaco === undefined) pedaco = this.criar(px, py);
    this.prontos.delete(chave); this.prontos.set(chave, pedaco);                                    // volta para o fim da fila
    return pedaco;
  }
  criar(px, py) {
    const { lado, mapa, escala } = this, B = mapa.bloco, c = document.createElement('canvas'), g = c.getContext('2d');
    let vazio = true;
    c.width = c.height = lado * B * escala; g.scale(escala, escala); g.translate(-px * lado * B, -py * lado * B);
    for (let cy = py * lado - 1; cy <= (py + 1) * lado; cy++) for (let cx = px * lado - 1; cx <= (px + 1) * lado; cx++) {   // um bloco a mais de cada lado: o capim do vizinho invade este pedaço
      const letra = mapa.letra(cx, cy);
      if (letra !== '.') { vazio = false; this.pintar(g, letra, cx * B, cy * B, cx, cy); }
    }
    return vazio ? null : c;                                                                        // céu não gasta memória
  }
}
// fim: pedacos
