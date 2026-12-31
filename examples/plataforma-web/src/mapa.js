// Transforma o texto de fase.js em um mundo: o que é sólido, onde estão as plataformas, moedas, inimigos e postes.
import { BLOCO, INIMIGOS } from './ajustes.js';

const LINHAS = 14;

export function lerFase(salas) {
  const topo = salas.reduce((s, sala) => s + (sala.sobe ?? 0), 0); // blocos que a fase sobe do começo ao fim
  const colunas = [], lugares = [];
  let nivel = topo;
  for (const sala of salas) {
    const largura = sala.mapa[0].length;
    const certa = sala.mapa.length === LINHAS && sala.mapa.every((l) => l.length === largura);
    if (!certa) throw new Error(`sala "${sala.nome}": são ${LINHAS} linhas, todas do mesmo tamanho`);
    nivel -= sala.sobe ?? 0;
    lugares.push({ nome: sala.nome, x0: colunas.length * BLOCO, x1: (colunas.length + largura) * BLOCO, chao: (nivel + 11) * BLOCO });
    for (let c = 0; c < largura; c++) colunas.push({ nivel, letras: sala.mapa.map((l) => l[c]).join('') });
  }
  const largura = colunas.length, altura = topo + LINHAS;
  const letra = (cx, cy) => {
    const c = colunas[cx];
    if (!c) return cy < 0 ? '.' : '#';                              // parede invisível antes do começo e depois do fim
    return cy < c.nivel ? '.' : c.letras[Math.min(cy - c.nivel, LINHAS - 1)]; // a última linha se repete para baixo
  };
  const solido = (cx, cy) => letra(cx, cy) === '#';

  const mapa = {
    largura: largura * BLOCO, altura: altura * BLOCO, colunas: largura, linhas: altura, salas: lugares, solido,
    plataformas: [], moedas: [], postes: [], inimigos: [], espinhos: [], inicio: null, fim: null,
  };
  for (let cy = 0; cy < altura; cy++) for (let cx = 0; cx < largura; cx++) {
    if (cy >= colunas[cx].nivel + LINHAS) continue;                 // linha repetida: já foi lida
    const x = cx * BLOCO, y = cy * BLOCO, meio = x + BLOCO / 2, base = y + BLOCO, c = letra(cx, cy);
    if (c === 'S' || c === 'L') {
      const antes = mapa.plataformas.find((p) => p.lua === (c === 'L') && p.y === y && p.x + p.l === x);
      if (antes) antes.l += BLOCO; else mapa.plataformas.push({ x, y, l: BLOCO, lua: c === 'L' });
    }
    if (c === 'o') mapa.moedas.push({ x: meio, y: y + BLOCO / 2 });
    if (c === 'i') mapa.postes.push({ x: meio, y: base });
    if (c === '^') mapa.espinhos.push({ x: x + 4, y: y + 10, l: BLOCO - 8, a: BLOCO - 10 });
    if (c === 'P') mapa.inicio = { x, y: base };
    if (c === 'F') mapa.fim = { x: meio, y: base };
    if (c === 'b') mapa.inimigos.push({ tipo: 'besouro', x0: x, x1: x, y: y + 3, t: cx });
    if (c === 'c') {                                                // anda até a parede ou até a beirada
      const livre = (q) => !solido(q, cy) && solido(q, cy + 1);
      let a = cx, b = cx;
      while (livre(a - 1)) a--;
      while (livre(b + 1)) b++;
      const { largura: l, altura: h } = INIMIGOS.caracol;
      mapa.inimigos.push({ tipo: 'caracol', x0: Math.max(a, cx - 4) * BLOCO, x1: (Math.min(b, cx + 4) + 1) * BLOCO - l, y: base - h, t: 0 });
    }
  }
  mapa.postes.sort((a, b) => a.x - b.x);
  return mapa;
}

/** Algum bloco cheio encosta neste retângulo? */
export function tocaBloco(mapa, x, y, l, a) {
  for (let cy = Math.floor(y / BLOCO); cy < Math.ceil((y + a) / BLOCO); cy++)
    for (let cx = Math.floor(x / BLOCO); cx < Math.ceil((x + l) / BLOCO); cx++) if (mapa.solido(cx, cy)) return true;
  return false;
}

/** Topo da plataforma acesa que os pés atravessaram neste passo, ou null. Só segura quem vem de cima. */
export function plataformaSob(mapa, noite, x, l, antes, agora) {
  for (const p of mapa.plataformas) if (p.lua === noite && antes <= p.y + 0.01 && agora > p.y && x < p.x + p.l && x + l > p.x) return p.y;
  return null;
}

/** Altura do chão da sala em que x está: serve à queda e à câmera. */
export const chaoDaqui = (mapa, x) => (mapa.salas.find((s) => x < s.x1) ?? mapa.salas.at(-1)).chao;
