// Texturas assadas uma vez, por código: ruído em quatro escalas, relevo do asfalto e o desenho das folhas. Nenhuma imagem vem de fora.
import * as THREE from 'three';

/** Ruído com semente que se repete a cada n células, para a textura não ter emenda. */
export function sorteador(semente) { let a = semente; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function grade(n, semente) {
  const sorteio = sorteador(semente), g = Float32Array.from({ length: n * n }, sorteio), s = (t) => t * t * (3 - 2 * t);
  return (u, v) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = s(x - i), fy = s(y - j), em = (a, b) => g[((b + n) % n) * n + ((a + n) % n)];
    return (em(i, j) * (1 - fx) + em(i + 1, j) * fx) * (1 - fy) + (em(i, j + 1) * (1 - fx) + em(i + 1, j + 1) * fx) * fy; };
}
const soma = (n, semente, oitavas) => { const g = Array.from({ length: oitavas }, (_, k) => grade(n * 2 ** k, semente + k)); return (u, v) => g.reduce((t, f, k) => t + f(u, v) * 0.5 ** (k + 1), 0) / (1 - 0.5 ** oitavas); };

function dados(px, n, anisotropia = 8) {
  const t = new THREE.DataTexture(px, n, n);
  Object.assign(t, { colorSpace: THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: anisotropia, needsUpdate: true });
  return t;
}
/** R: manchas grandes. G: médias. B: pequenas. A: grão. Uma leitura no shader no lugar de vinte contas de ruído: é o que cabe no celular. */
export function ruidoAssado(n = 512) {
  const canais = [soma(4, 1, 5), soma(13, 20, 4), soma(48, 40, 3), soma(170, 60, 1)], px = new Uint8Array(n * n * 4);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++) for (const f of canais) px[i++] = Math.max(0, Math.min(255, ((f(x / n, y / n) - 0.5) * 1.7 + 0.5) * 255));
  return dados(px, n);
}
/** Relevo da brita (skill normal-maps): altura vira normal por diferença central. */
export function relevoDoAsfalto(n = 512, metros = 2.4, fundo = 0.007) {
  const pedra = soma(90, 7, 2), onda = soma(9, 11, 3), h = Float32Array.from({ length: n * n }, (_, i) => { const u = (i % n) / n, v = Math.floor(i / n) / n; return pedra(u, v) ** 1.6 * 0.75 + onda(u, v) * 0.5; });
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
  const n = 256, sorteio = sorteador(5);
  return desenhar(n * 2, n * 2, (g) => {
    const quadro = (cx, cy, pintar) => { g.save(); g.beginPath(); g.rect(cx * n, cy * n, n, n); g.clip(); g.translate(cx * n + n / 2, cy * n + n / 2); pintar(); g.restore(); };
    const tom = (min = 130) => { const v = Math.round(min + sorteio() * (255 - min)); return `rgb(${v},${v},${v})`; };
    quadro(0, 0, () => { g.lineCap = 'round'; for (let i = 0; i < 190; i++) { const a = sorteio() * 6.283, r = n * (0.2 + 0.27 * sorteio()); g.strokeStyle = tom(90); g.lineWidth = 3 + sorteio() * 4; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.15, Math.sin(a) * r * 0.15); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); } });
    quadro(1, 0, () => { for (let i = 0; i < 46; i++) { const a = sorteio() * 6.283, d = Math.sqrt(sorteio()) * n * 0.36, x = Math.cos(a) * d, y = Math.sin(a) * d, r = n * (0.045 + sorteio() * 0.035); g.fillStyle = tom(150); for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + Math.cos(k * 1.257 + a) * r * 0.8, y + Math.sin(k * 1.257 + a) * r * 0.8, r * 0.7, r * 0.55, k * 1.257 + a, 0, 7); g.fill(); } } });
    quadro(0, 1, () => { for (let i = 0; i < 90; i++) { const a = sorteio() * 6.283, d = Math.sqrt(sorteio()) * n * 0.37; g.fillStyle = tom(110); g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d, n * 0.07, n * 0.03, sorteio() * 6.283, 0, 7); g.fill(); } });
    quadro(1, 1, () => { for (let i = 0; i < 34; i++) { const x = (sorteio() - 0.5) * n * 0.7, t = (sorteio() - 0.5) * n * 0.5, h = n * (0.45 + sorteio() * 0.45); g.fillStyle = tom(120); g.beginPath(); g.moveTo(x - 5, n / 2); g.quadraticCurveTo(x + t * 0.2, n / 2 - h * 0.6, x + t, n / 2 - h); g.quadraticCurveTo(x + t * 0.3 + 6, n / 2 - h * 0.5, x + 6, n / 2); g.fill(); } });
    g.fillStyle = '#fff'; g.fillRect(0, 0, 14, 14);
  });
}
