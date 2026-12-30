#!/usr/bin/env node
// Cinemática inversa de dois ossos (perna ou braço) e casamento de passada. Copie as funções para o jogo.
// Uso: node ik.mjs --teste

/**
 * raiz, alvo: [x,y]; a, b: comprimento dos ossos; lado: 1 ou -1 escolhe para onde o joelho dobra.
 * Devolve a junta do meio, a ponta alcançada e os ângulos absolutos dos dois ossos, em radianos.
 */
export function doisOssos(raiz, alvo, a, b, lado = 1) {
  const dx = alvo[0] - raiz[0], dy = alvo[1] - raiz[1];
  // Nunca estica 100%: perna totalmente reta faz o joelho estalar entre os dois lados.
  const d = Math.min(Math.max(Math.hypot(dx, dy), Math.abs(a - b) + 1e-4), (a + b) * 0.9995);
  const base = Math.atan2(dy, dx), cosA = (a * a + d * d - b * b) / (2 * a * d);
  const a1 = base + lado * Math.acos(Math.min(1, Math.max(-1, cosA)));
  const meio = [raiz[0] + Math.cos(a1) * a, raiz[1] + Math.sin(a1) * a];
  const fim = [raiz[0] + Math.cos(base) * d, raiz[1] + Math.sin(base) * d];
  return { meio, fim, angulos: [a1, Math.atan2(fim[1] - meio[1], fim[0] - meio[0])] };
}

/** Velocidade de reprodução para o pé não patinar: velocidade real ÷ velocidade em que a animação foi feita. */
export const passada = (velocidade, velocidadeDoClipe, min = 0.6, max = 1.6) => Math.min(max, Math.max(min, velocidade / velocidadeDoClipe));

/** Mistura independente da taxa de quadros: mesma resposta a 30 ou 144 FPS. meiaVida em segundos. */
export const suavizar = (atual, alvo, meiaVida, dt) => alvo + (atual - alvo) * 2 ** (-dt / meiaVida);

function testar() {
  const perto = (x, y, e = 1e-6) => Math.abs(x - y) <= e, dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const certo = (c, m) => { if (!c) throw new Error(m); };
  for (let i = 0; i < 500; i++) {
    const t = i * 0.7, alvo = [Math.cos(t) * (0.2 + (i % 9) * 0.09), -Math.abs(Math.sin(t)) * 0.8], r = doisOssos([0, 0], alvo, 0.45, 0.42);
    certo(perto(dist([0, 0], r.meio), 0.45) && perto(dist(r.meio, r.fim), 0.42), 'osso mudou de comprimento');
    if (Math.hypot(...alvo) < 0.86) certo(dist(r.fim, alvo) < 1e-6 || Math.hypot(...alvo) < 0.031, 'não alcançou alvo alcançável');
  }
  const longe = doisOssos([0, 0], [0, -5], 0.45, 0.42); certo(longe.fim.every(Number.isFinite) && dist([0, 0], longe.fim) < 0.87, 'alvo longe quebrou');
  certo(doisOssos([0, 0], [0, -0.6], 0.45, 0.42, 1).meio[0] * doisOssos([0, 0], [0, -0.6], 0.45, 0.42, -1).meio[0] < 0, 'o lado do joelho não mudou');
  certo(passada(3, 1.5) === 1.6 && perto(passada(1.5, 1.5), 1), 'passada errada');
  const rodar = (fps) => { let v = 0; for (let i = 0; i < fps; i++) v = suavizar(v, 1, 0.1, 1 / fps); return v; };
  certo(perto(rodar(30), rodar(144), 1e-9), 'suavização depende do FPS');
  console.log('ok');
}
const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv.includes('--teste')) testar(); else if (argv[1]?.endsWith('ik.mjs')) console.log('node ik.mjs --teste');
