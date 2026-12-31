// Texturas assadas uma vez, por código: ruído em quatro escalas, relevo do asfalto e o desenho das folhas. Nenhuma imagem vem de fora.
import * as THREE from 'three';

/** Sorteio com semente: a mesma sequência em toda máquina. */
export function sorteador(a) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Ruído que se repete a cada n células, para a textura não ter emenda. */
function grade(n, semente) {
  const g = Float32Array.from({ length: n * n }, sorteador(semente)), suave = (t) => t * t * (3 - 2 * t), em = (a, b) => g[(b % n) * n + (a % n)];
  return (u, v) => {
    const i = Math.floor(u * n), j = Math.floor(v * n), x = suave(u * n - i), y = suave(v * n - j);
    return (em(i, j) * (1 - x) + em(i + 1, j) * x) * (1 - y) + (em(i, j + 1) * (1 - x) + em(i + 1, j + 1) * x) * y;
  };
}
/** Oitavas somadas, cada uma com o dobro da frequência e metade da força. Devolve de 0 a 1. */
function soma(n, semente, oitavas) {
  const g = Array.from({ length: oitavas }, (_, k) => grade(n * 2 ** k, semente + k)), total = 1 - 0.5 ** oitavas;
  return (u, v) => g.reduce((t, f, k) => t + f(u, v) * 0.5 ** (k + 1), 0) / total;
}

function dados(px, n) {
  return Object.assign(new THREE.DataTexture(px, n, n), {
    colorSpace: THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true,
  });
}
/** R: manchas grandes. G: médias. B: pequenas. A: grão. Uma leitura no shader no lugar de vinte contas de ruído: é o que cabe no celular. */
export function ruidoAssado(n = 512) {
  const canais = [soma(4, 1, 5), soma(13, 20, 4), soma(48, 40, 3), soma(170, 60, 1)], px = new Uint8Array(n * n * 4);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++) for (const f of canais) px[i++] = Math.max(0, Math.min(255, ((f(x / n, y / n) - 0.5) * 1.7 + 0.5) * 255));
  return dados(px, n);
}
/** Relevo da brita (skill normal-maps): altura vira normal por diferença central. */
export function relevoDoAsfalto(n = 512, metros = 2.4, fundo = 0.007) {
  const pedra = soma(90, 7, 2), onda = soma(9, 11, 3), alto = (u, v) => pedra(u, v) ** 1.6 * 0.75 + onda(u, v) * 0.5;
  const h = Float32Array.from({ length: n * n }, (_, i) => alto((i % n) / n, Math.floor(i / n) / n));
  const px = new Uint8Array(n * n * 4), forca = (fundo * n) / (2 * metros), em = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) {
    const dx = (em(x - 1, y) - em(x + 1, y)) * forca, dy = (em(x, y - 1) - em(x, y + 1)) * forca, inv = 1 / Math.hypot(dx, dy, 1);
    px.set([(dx * inv * 0.5 + 0.5) * 255, (dy * inv * 0.5 + 0.5) * 255, (inv * 0.5 + 0.5) * 255, 255], i);
  }
  return dados(px, n);
}

export function desenhar(largura, altura, pintar) {
  const c = Object.assign(document.createElement('canvas'), { width: largura, height: altura }); pintar(c.getContext('2d'), largura, altura);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Um quadro por planta, em cinza claro: grimpa de araucária, flor, folha e capim. A cor vem do vértice. O canto (0, 0) é liso, para tronco e galho. */
export function folhas() {
  const n = 256, sorteio = sorteador(5), vezes = (quantas, f) => { for (let i = 0; i < quantas; i++) f(sorteio() * 6.283); };
  return desenhar(n * 2, n * 2, (g) => {
    const tom = (min) => { const v = Math.round(min + sorteio() * (255 - min)); g.fillStyle = g.strokeStyle = `rgb(${v},${v},${v})`; };
    const elipse = (x, y, rx, ry, giro) => { g.beginPath(); g.ellipse(x, y, rx, ry, giro, 0, 7); g.fill(); };
    const quadro = (coluna, linha, pintar) => { g.save(); g.beginPath(); g.rect(coluna * n, linha * n, n, n); g.clip(); g.translate((coluna + 0.5) * n, (linha + 0.5) * n); pintar(); g.restore(); };
    quadro(0, 0, () => vezes(190, (a) => { // grimpa: espinhos saindo do meio
      const r = n * (0.2 + 0.27 * sorteio()), c = Math.cos(a) * r, s = Math.sin(a) * r; tom(90);
      g.lineCap = 'round'; g.lineWidth = 3 + sorteio() * 4; g.beginPath(); g.moveTo(c * 0.15, s * 0.15); g.lineTo(c, s); g.stroke();
    }));
    quadro(1, 0, () => vezes(46, (a) => { // flor de cinco pétalas
      const d = Math.sqrt(sorteio()) * n * 0.36, r = n * (0.045 + sorteio() * 0.035); tom(150);
      for (let k = a; k < a + 6.2; k += 1.257) elipse(Math.cos(a) * d + Math.cos(k) * r * 0.8, Math.sin(a) * d + Math.sin(k) * r * 0.8, r * 0.7, r * 0.55, k);
    }));
    quadro(0, 1, () => vezes(90, (a) => { const d = Math.sqrt(sorteio()) * n * 0.37; tom(110); elipse(Math.cos(a) * d, Math.sin(a) * d, n * 0.07, n * 0.03, sorteio() * 6.283); })); // folha
    quadro(1, 1, () => vezes(34, () => { // capim
      const x = (sorteio() - 0.5) * n * 0.7, cai = (sorteio() - 0.5) * n * 0.5, pe = n / 2, h = n * (0.45 + sorteio() * 0.45); tom(120);
      g.beginPath(); g.moveTo(x - 5, pe); g.quadraticCurveTo(x + cai * 0.2, pe - h * 0.6, x + cai, pe - h); g.quadraticCurveTo(x + cai * 0.3 + 6, pe - h * 0.5, x + 6, pe); g.fill();
    }));
    g.fillStyle = '#fff'; g.fillRect(0, 0, 14, 14);
  });
}
