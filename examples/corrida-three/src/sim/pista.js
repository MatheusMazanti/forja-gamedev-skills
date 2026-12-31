// A pista é uma linha central. Largura, muro, poças, linha ideal e velocidade de cada curva saem dela. Tudo se mede em s (metros desde a largada) e lado (metros do meio, positivo à direita).
import { CARRO } from './carro.js';

export const MEIA = 6.5, MURO = 9; // meia largura do asfalto e distância do meio até a proteção; entre os dois, terra molhada
const PONTOS = [[-150, 0], [-50, -3], [60, 0], [150, 4], [226, 30], [262, 92], [236, 148], [168, 156], [104, 138], [52, 146], [28, 180], [54, 214], [104, 220], [150, 232],
  [168, 272], [132, 318], [58, 322], [-2, 286], [-62, 262], [-120, 276], [-186, 268], [-236, 216], [-240, 150], [-262, 92], [-256, 40], [-214, 8]];

/** Catmull-Rom centrípeta: passa por todos os pontos e não dá laço em ponto apertado. */
function curva([a, b, c, d], t) {
  const nos = [0]; for (const [p, q] of [[a, b], [b, c], [c, d]]) nos.push(nos.at(-1) + Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1])));
  const u = nos[1] + (nos[2] - nos[1]) * t, mix = (p, q, i, j) => p.map((v, k) => v + ((q[k] - v) * (u - nos[i])) / (nos[j] - nos[i]));
  const ab = mix(a, b, 0, 1), bc = mix(b, c, 1, 2), cd = mix(c, d, 2, 3);
  return mix(mix(ab, bc, 0, 2), mix(bc, cd, 1, 3), 1, 2);
}

function tracar() {
  const fina = [], n = PONTOS.length;
  for (let i = 0; i < n; i++) for (let k = 0; k < 60; k++) fina.push(curva([-1, 0, 1, 2].map((d) => PONTOS[(i + d + n) % n]), k / 60));
  const ate = [0]; for (let i = 1; i <= fina.length; i++) { const p = fina[i - 1], q = fina[i % fina.length]; ate.push(ate[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
  const total = ate.at(-1), quantos = Math.round(total / 2), passo = total / quantos, x = [], z = [], ang = [], k = [];
  for (let i = 0, j = 0; i < quantos; i++) { // um ponto a cada 2 m, mais ou menos
    while (ate[j + 1] < i * passo) j++;
    const f = (i * passo - ate[j]) / (ate[j + 1] - ate[j]), p = fina[j], q = fina[(j + 1) % fina.length];
    x.push(p[0] + (q[0] - p[0]) * f); z.push(p[1] + (q[1] - p[1]) * f);
  }
  const em = (l, i) => l[(i + quantos) % quantos];
  for (let i = 0; i < quantos; i++) ang.push(Math.atan2(em(z, i + 1) - em(z, i - 1), em(x, i + 1) - em(x, i - 1)));
  for (let i = 0; i < quantos; i++) k.push(giroCurto(em(ang, i + 2) - em(ang, i - 2)) / (4 * passo)); // curvatura: 1 ÷ raio, positiva à direita
  return { x, z, ang, k, n: quantos, passo, total };
}
export const giroCurto = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const PISTA = tracar();
const { n, passo } = PISTA, volta = (i) => ((i % n) + n) % n;

/** Onde um ponto do mundo cai na pista. Procura só perto de onde ele estava (i): na pista inteira, ele pularia de trecho. */
export function projetar(x, z, i) {
  const longe = (j) => (x - PISTA.x[j]) ** 2 + (z - PISTA.z[j]) ** 2;
  for (;;) { const f = volta(i + 1), t = volta(i - 1), d = longe(i); if (longe(f) < d) i = f; else if (longe(t) < d) i = t; else break; }
  const a = PISTA.ang[i], dx = x - PISTA.x[i], dz = z - PISTA.z[i], adiante = Math.cos(a) * dx + Math.sin(a) * dz;
  return { i, s: (i * passo + adiante + PISTA.total) % PISTA.total, lado: -Math.sin(a) * dx + Math.cos(a) * dz, ang: a + PISTA.k[i] * adiante };
}
/** Ponto do mundo em s e lado: [x, z, ângulo da pista]. */
export function ponto(s, lado = 0) {
  const f = (((s / passo) % n) + n) % n, i = Math.floor(f), t = f - i, j = volta(i + 1), a = PISTA.ang[i] + giroCurto(PISTA.ang[j] - PISTA.ang[i]) * t;
  return [PISTA.x[i] + (PISTA.x[j] - PISTA.x[i]) * t - Math.sin(a) * lado, PISTA.z[i] + (PISTA.z[j] - PISTA.z[i]) * t + Math.cos(a) * lado, a];
}

// --- Poças: s, lado, meio comprimento e meia largura. É a regra do jogo, então moram aqui, e o desenho lê a mesma função.
export const POCAS = [
  [150, 2.6, 16, 2.6], [262, -3.6, 9, 1.8], [352, -1.5, 13, 2.4], [436, -2.6, 24, 3.2], [520, 1.6, 10, 2.2], [622, 3.4, 10, 2], [722, 2.6, 15, 3], [806, -3, 9, 2],
  [902, -2.2, 17, 3], [990, -0.6, 13, 2.6], [1072, 3.8, 9, 1.8], [1196, 1.4, 15, 2.8], [1330, -2.4, 24, 3.2], [1462, 2.2, 10, 2.2], [1566, -2, 19, 3], [1650, 3.4, 9, 2],
  [1688, -2.9, 13, 2.7],
];
/** Ruído suave de 0 a 1. O sorteio é com inteiros, sem seno: dá o mesmo número em qualquer navegador. */
export function ruido(x, y) {
  const i = Math.floor(x), j = Math.floor(y), suave = (t) => t * t * (3 - 2 * t), u = suave(x - i), v = suave(y - j);
  const sorte = (a, b) => { let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  return (sorte(i, j) * (1 - u) + sorte(i + 1, j) * u) * (1 - v) + (sorte(i, j + 1) * (1 - u) + sorte(i + 1, j + 1) * u) * v;
}
/** Quanto há de água, de 0 (seco) a 1 (fundo da poça). */
export function agua(s, lado) {
  let maior = 0;
  for (const [s0, l0, c, l] of POCAS) {
    const ds = giroCurto(((s - s0) / PISTA.total) * 2 * Math.PI) * PISTA.total / (2 * Math.PI);
    if (Math.abs(ds) < c * 1.5) maior = Math.max(maior, 1.25 - Math.hypot(ds / c, (lado - l0) / l) - 0.55 * ruido(s * 0.22, lado * 0.7 + 9));
  }
  return Math.min(1, Math.max(0, maior * 4));
}
/** Quanto o pneu segura e quanto o chão freia, em cada piso. */
export function piso(s, lado) {
  if (Math.abs(lado) > MEIA + 0.4) return { segura: 0.62, freia: 2.6, agua: 0, terra: true };
  const a = agua(s, lado); return { segura: 1 - 0.42 * a, freia: 0, agua: a, terra: false };
}

/** Linha ideal: a faixa mais reta que cabe na pista, achada de longe para perto. Devolve o lado e a velocidade máxima em cada ponto. */
function ideal() {
  const lado = new Array(n).fill(0), at = (i, l) => [PISTA.x[i] - Math.sin(PISTA.ang[i]) * l, PISTA.z[i] + Math.cos(PISTA.ang[i]) * l], cabe = MEIA - 1.7;
  for (const h of [24, 12, 6, 3]) for (let v = 0; v < 160; v++) for (let i = 0; i < n; i++) {
    const viz = [-2, -1, 1, 2].map((d) => at(volta(i + d * h), lado[volta(i + d * h)])), a = PISTA.ang[i];
    const reta = (e) => (4 * (viz[1][e] + viz[2][e]) - viz[0][e] - viz[3][e]) / 6, quer = -Math.sin(a) * (reta(0) - PISTA.x[i]) + Math.cos(a) * (reta(1) - PISTA.z[i]);
    lado[i] = Math.max(-cabe, Math.min(cabe, lado[i] + (quer - lado[i]) * 0.5));
  }
  // 0,78: em curva constante o carro da skill entrega 86% da aderência (medido), e um pouco fica de folga.
  const vel = lado.map((_, i) => {
    const [ax, az] = at(volta(i - 4), lado[volta(i - 4)]), [bx, bz] = at(i, lado[i]), [cx, cz] = at(volta(i + 4), lado[volta(i + 4)]);
    const gira = Math.abs(giroCurto(Math.atan2(cz - bz, cx - bx) - Math.atan2(bz - az, bx - ax))), anda = (Math.hypot(bx - ax, bz - az) + Math.hypot(cx - bx, cz - bz)) / 2;
    return Math.min(62, Math.sqrt((CARRO.aderencia * 9.81 * 0.78 * anda) / Math.max(1e-4, gira)));
  });
  for (let v = 0; v < 2; v++) for (let i = n - 1; i >= 0; i--) vel[i] = Math.min(vel[i], Math.sqrt(vel[volta(i + 1)] ** 2 + 2 * 8 * passo)); // a freada começa antes da curva
  return { lado, vel };
}
export const LINHA = ideal();
