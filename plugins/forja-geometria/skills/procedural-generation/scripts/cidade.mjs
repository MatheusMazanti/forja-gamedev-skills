#!/usr/bin/env node
// Gera uma cidade a partir de um número (semente) e confere se ela é jogável. Também é importado pela demo.
// Uso: node cidade.mjs --semente 7 [--tamanho 48] [--json]   |   node cidade.mjs --teste

export const RUA = 0, PREDIO = 1, PRACA = 2;

/** Hash inteiro de (semente, x, y) em [0,1): cada célula tem seu sorteio, em qualquer ordem de geração. */
// trecho: sorteio
export function sorteio(semente, x, y, canal = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul((semente | 0) + 1013 * canal, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
// fim: sorteio

function montar(semente, n) {
  const mapa = new Uint8Array(n * n).fill(PREDIO), altura = new Float32Array(n * n), quadras = [];
  let id = 0;
  // Divide o terreno em dois, com uma rua no corte, até a quadra ficar do tamanho desejado.
  const dividir = (x, y, w, h) => {
    const k = id++, maior = Math.max(w, h);
    if (maior <= 7 || (maior <= 12 && sorteio(semente, k, 0) < 0.35)) return quadras.push({ x, y, w, h, k });
    const emX = w >= h, m = 3 + Math.floor(sorteio(semente, k, 1) * (maior - 6));
    for (let i = 0; i < (emX ? h : w); i++) mapa[(emX ? y + i : y + m) * n + (emX ? x + m : x + i)] = RUA;
    if (emX) { dividir(x, y, m, h); dividir(x + m + 1, y, w - m - 1, h); } else { dividir(x, y, w, m); dividir(x, y + m + 1, w, h - m - 1); }
  };
  for (let i = 0; i < n; i++) for (const c of [i, (n - 1) * n + i, i * n, i * n + n - 1]) mapa[c] = RUA; // anel externo liga tudo
  dividir(1, 1, n - 2, n - 2);
  for (const q of quadras) {
    const praca = sorteio(semente, q.k, 2) < 0.08;
    for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) {
      const centro = 1 - Math.hypot(x - n / 2, y - n / 2) / (n * 0.7);         // mais alto no centro
      mapa[y * n + x] = praca ? PRACA : PREDIO;
      altura[y * n + x] = praca ? 0 : 1.5 + Math.max(0, centro) ** 2 * 11 * (0.35 + sorteio(semente, x, y, 3)) + sorteio(semente, q.k, 4) * 2;
    }
  }
  return { semente, n, mapa, altura, quadras };
}

/** Distância em passos a partir de (x,y), andando só pela rua. -1 = inalcançável. */
export function distancias({ n, mapa }, x, y) {
  const d = new Int32Array(n * n).fill(-1), fila = [y * n + x]; d[fila[0]] = 0;
  for (let i = 0; i < fila.length; i++) {
    const c = fila[i], cx = c % n, cy = (c / n) | 0;
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const vx = cx + ax, vy = cy + ay, v = vy * n + vx; if (vx >= 0 && vy >= 0 && vx < n && vy < n && d[v] < 0 && mapa[v] === RUA) { d[v] = d[c] + 1; fila.push(v); } }
  }
  return d;
}

export function validar(c) {
  const d = distancias(c, 0, 0), problemas = []; let ruas = 0, ilhadas = 0, longe = 0;
  for (let i = 0; i < d.length; i++) if (c.mapa[i] === RUA) { ruas++; if (d[i] < 0) ilhadas++; else longe = Math.max(longe, d[i]); }
  const frac = ruas / d.length;
  if (ilhadas) problemas.push(`${ilhadas} trechos de rua inalcançáveis`);
  if (frac < 0.12 || frac > 0.45) problemas.push(`rua em ${(frac * 100).toFixed(0)}% do mapa`);
  if (c.quadras.length < 8) problemas.push(`só ${c.quadras.length} quadras`);
  return { ok: !problemas.length, problemas, ruas, longe };
}

/** Gera e valida. Se reprovar, tenta sementes derivadas, sempre as mesmas para a mesma entrada. */
export function gerarCidade(semente, n = 48, tentativas = 8) {
  for (let t = 0; t < tentativas; t++) { const c = montar(semente + t * 7919, n), v = validar(c); if (v.ok) return { ...c, pedido: semente, tentativa: t, ...v }; }
  throw new Error(`semente ${semente}: nenhuma cidade válida em ${tentativas} tentativas`);
}

/** Correlação entre dois sorteios nas mesmas células: perto de 0, um não diz nada sobre o outro. */
function correlacao(f, g) {
  let a = 0, b = 0, ab = 0, aa = 0, bb = 0, n = 0;
  for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++) { const u = f(x, y), v = g(x, y); a += u; b += v; ab += u * v; aa += u * u; bb += v * v; n++; }
  return (ab / n - (a / n) * (b / n)) / Math.sqrt((aa / n - (a / n) ** 2) * (bb / n - (b / n) ** 2));
}

function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); };
  certo(sorteio(7, 6, 2) === 0.9057365730404854, 'o sorteio mudou: as cidades salvas por semente também');
  const este = (x, y) => sorteio(7, x, y);
  for (const [nome, outro] of [['célula vizinha', (x, y) => sorteio(7, x + 1, y)], ['célula de baixo', (x, y) => sorteio(7, x, y + 1)], ['semente seguinte', (x, y) => sorteio(8, x, y)], ['outro canal', (x, y) => sorteio(7, x, y, 1)]])
    certo(Math.abs(correlacao(este, outro)) < 0.03, `o sorteio repete o padrão: ${nome}`);
  const igual = (a, b) => a.mapa.every((v, i) => v === b.mapa[i]) && a.altura.every((v, i) => v === b.altura[i]);
  const a = gerarCidade(7), b = gerarCidade(7), c = gerarCidade(8);
  if (!igual(a, b)) throw new Error('a mesma semente gerou cidades diferentes');
  if (igual(a, c)) throw new Error('sementes diferentes geraram a mesma cidade');
  let refeitas = 0, quadras = 0, pracas = 0; const centro = [0, 0], borda = [0, 0];
  for (let s = 0; s < 500; s++) {
    const x = gerarCidade(s); refeitas += x.tentativa > 0; quadras += x.quadras.length;
    for (const q of x.quadras) pracas += x.mapa[q.y * x.n + q.x] === PRACA;
    x.altura.forEach((h, i) => { const d = Math.hypot(i % x.n - x.n / 2, Math.floor(i / x.n) - x.n / 2), onde = d < 8 ? centro : borda; if (h && (d < 8 || d > 20)) { onde[0] += h; onde[1]++; } });
  }
  const praca = pracas / quadras, vezes = (centro[0] / centro[1]) / (borda[0] / borda[1]);
  certo(praca > 0.06 && praca < 0.1, `praças em ${(praca * 100).toFixed(1)}% das quadras, no lugar de 8%`);
  certo(vezes > 2, 'os prédios não são mais altos no centro');
  // Um mapa pequeno reprova bastante por ter poucas quadras: é onde a semente derivada trabalha.
  let pequenas = 0; for (let s = 0; s < 100; s++) { const x = gerarCidade(s, 20), y = gerarCidade(s, 20); pequenas += x.tentativa > 0; certo(igual(x, y) && x.tentativa === y.tentativa, 'a nova tentativa não é determinística'); }
  certo(pequenas > 10, 'nenhuma cidade pequena precisou da semente derivada');
  const quebrada = { ...a, mapa: a.mapa.slice() }; quebrada.mapa[1] = quebrada.mapa[a.n] = PREDIO; // fecha a saída do canto
  if (validar(quebrada).ok) throw new Error('o validador aceitou uma cidade sem ligação');
  certo(!validar({ ...a, mapa: a.mapa.map((v) => (v === PRACA ? RUA : v)).fill(RUA, 0, a.n * 20) }).ok, 'o validador aceitou uma cidade quase só de rua');
  certo(!validar({ ...a, quadras: a.quadras.slice(0, 7) }).ok, 'o validador aceitou uma cidade com poucas quadras');
  console.log(`ok: 500 sementes válidas, ${refeitas} precisaram de nova tentativa (em mapas de 20x20, ${pequenas} de 100); praças em ${(praca * 100).toFixed(1)}% das quadras; centro ${vezes.toFixed(1)} vezes mais alto que a borda`);
}

if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('cidade.mjs')) {
  const arg = (k, p) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? p : Number(process.argv[i + 1]); };
  if (process.argv.includes('--teste')) testar();
  else if (process.argv.includes('--help')) console.log('node cidade.mjs --semente 7 [--tamanho 48] [--json] | --teste');
  else {
    const c = gerarCidade(arg('semente', 7), arg('tamanho', 48));
    if (process.argv.includes('--json')) console.log(JSON.stringify({ ...c, mapa: [...c.mapa], altura: [...c.altura].map((x) => +x.toFixed(2)) }));
    else { for (let y = 0; y < c.n; y++) console.log([...c.mapa.slice(y * c.n, (y + 1) * c.n)].map((v) => '·█♣'[v]).join('')); console.log(`semente ${c.pedido}: ${c.quadras.length} quadras, ${c.ruas} trechos de rua, ponto mais distante a ${c.longe} passos`); }
  }
}
