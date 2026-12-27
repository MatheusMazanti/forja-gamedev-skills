// Lado do navegador: monta a cena, captura "antes", aplica a técnica, captura "depois".
import * as THREE from 'three';
import * as util from './util.js';

/** Gerador pseudoaleatório com semente (mulberry32): a mesma demo gera sempre a mesma imagem. */
export function criarRng(semente = 1) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function estatisticas(px) {
  const n = px.length / 4;
  let soma = 0, soma2 = 0, claro = 0, escuro = 0, sat = 0, max = 0;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    soma += l; soma2 += l * l;
    if (l > 0.98) claro++;
    if (l < 0.02) escuro++;
    if (l > max) max = l;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    sat += mx ? (mx - mn) / mx : 0;
  }
  const media = soma / n;
  return { luzMedia: media, luzDesvio: Math.sqrt(Math.max(0, soma2 / n - media * media)), luzMax: max,
    fracEstourada: claro / n, fracPreta: escuro / n, saturacao: sat / n };
}

function diferenca(a, b) {
  let soma = 0, mudou = 0;
  const n = a.length / 4;
  for (let i = 0; i < a.length; i += 4) {
    const d = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 765;
    soma += d;
    if (d > 0.02) mudou++;
  }
  return { media: soma / n, fracMudou: mudou / n };
}

window.rodar = async ({ url, largura, altura, mutante }) => {
  const demo = await import(url);
  const meta = { frames: 1, dt: 1 / 60, legendaAntes: 'antes', legendaDepois: 'depois', ...(demo.meta ?? {}) };
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, ...(meta.renderer ?? {}) });
  renderer.setPixelRatio(1);
  renderer.setSize(largura, altura);
  renderer.info.autoReset = false; // soma todas as passadas do quadro (sombra, reflexo, pós)
  document.body.appendChild(renderer.domElement);
  const erros = [];
  renderer.debug.onShaderError = (gl, prog, vs, fs) =>
    erros.push(`shader: ${gl.getProgramInfoLog(prog)} ${gl.getShaderInfoLog(vs) ?? ''} ${gl.getShaderInfoLog(fs) ?? ''}`.trim());

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, largura / altura, 0.1, 500);
  camera.position.set(0, 2, 6);
  camera.lookAt(0, 0.5, 0);
  const ctx = { THREE, renderer, scene, camera, width: largura, height: altura, rng: criarRng(7), criarRng, util,
    tempo: 0, addon: (p) => import(`three/addons/${p}`),
    render: null };
  ctx.render = () => renderer.render(ctx.scene, ctx.camera);

  const capturar = async (estado) => {
    ctx.tempo = 0;
    let ms = 0;
    ctx.render(0); // aquecimento: compila shaders e converte o ambiente (PMREM) fora da contagem
    for (let f = 0; f < meta.frames; f++) {
      ctx.tempo = f * meta.dt;
      demo.update?.(ctx, estado, ctx.tempo, meta.dt);
      renderer.info.reset();
      const t0 = performance.now();
      ctx.render(meta.dt);
      ms = performance.now() - t0;
    }
    const c = document.createElement('canvas');
    c.width = largura; c.height = altura;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(renderer.domElement, 0, 0, largura, altura);
    const i = renderer.info;
    return { canvas: c, px: g.getImageData(0, 0, largura, altura).data,
      metricas: { chamadas: i.render.calls, triangulos: i.render.triangles, geometrias: i.memory.geometries,
        texturas: i.memory.textures, programas: i.programs?.length ?? 0, msCpu: ms, ...((await demo.measure?.(ctx, estado)) ?? {}) } };
  };

  const estado = (await demo.setup(ctx)) ?? {};
  const a = await capturar(estado);
  // Demo em degraus: aplica um passo por vez e guarda a imagem de cada um.
  const etapas = [];
  if (mutante) { /* não aplica nada: o check precisa reprovar */ } else if (demo.passos) {
    let ant = a;
    for (const { nome, fazer } of demo.passos) {
      await fazer(ctx, estado);
      const c = await capturar(estado);
      etapas.push({ nome, canvas: c.canvas, dif: diferenca(ant.px, c.px), ...estatisticas(c.px) });
      ant = c;
    }
  } else await demo.apply(ctx, estado);
  const d = await capturar(estado);

  const antes = { ...estatisticas(a.px), ...a.metricas };
  const depois = { ...estatisticas(d.px), ...d.metricas };
  const dif = diferenca(a.px, d.px);
  const checks = (demo.check?.({ antes, depois, dif, etapas, pxAntes: a.px, pxDepois: d.px, width: largura, height: altura }) ?? [])
    .map((c) => ({ nome: c.nome, ok: !!c.ok, detalhe: String(c.detalhe ?? '') }));

  // Painel lado a lado para o README e para o agente olhar.
  const p = document.createElement('canvas');
  p.width = largura * 2 + 4; p.height = altura;
  const g = p.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, p.width, p.height);
  g.drawImage(a.canvas, 0, 0); g.drawImage(d.canvas, largura + 4, 0);
  g.font = '600 18px sans-serif'; g.textBaseline = 'middle';
  [[meta.legendaAntes, 0], [meta.legendaDepois, largura + 4]].forEach(([t, x]) => {
    const w = g.measureText(t).width + 20;
    g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x + 10, 10, w, 30);
    g.fillStyle = '#fff'; g.fillText(t, x + 20, 26);
  });
  if (etapas.length) { // tira: "antes" e cada degrau, em grade de 3 colunas
    const quadros = [{ nome: meta.legendaAntes, canvas: a.canvas }, ...etapas], col = 3, lw = largura * 0.75, lh = altura * 0.75;
    p.width = col * lw + (col - 1) * 4; p.height = Math.ceil(quadros.length / col) * (lh + 4) - 4;
    g.fillStyle = '#fff'; g.fillRect(0, 0, p.width, p.height); g.font = '600 17px sans-serif'; g.textBaseline = 'middle';
    quadros.forEach((q, i) => {
      const x = (i % col) * (lw + 4), y = Math.floor(i / col) * (lh + 4), t = `${i || ''}${i ? '. ' : ''}${q.nome}`;
      g.drawImage(q.canvas, x, y, lw, lh); g.fillStyle = 'rgba(0,0,0,.68)'; g.fillRect(x + 8, y + 8, g.measureText(t).width + 18, 27); g.fillStyle = '#fff'; g.fillText(t, x + 17, y + 22);
    });
  }
  return { meta: { titulo: meta.titulo }, etapas: etapas.map(({ canvas, ...e }) => e), antes, depois, dif, checks, erros,
    imagens: { antes: a.canvas.toDataURL('image/png'), depois: d.canvas.toDataURL('image/png'), painel: p.toDataURL('image/jpeg', 0.82) } };
};
window.pronto = true;
