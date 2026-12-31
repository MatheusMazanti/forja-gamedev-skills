// Melhor volta, fantasma e opções no navegador. Armazenamento bloqueado ou arquivo estragado não derruba o jogo: ele só começa sem recorde.
import { PISTA } from './sim/pista.js';

const CHAVE = 'lusco-fusco', VERSAO = 1, TRACADO = Math.round(PISTA.total * 100); // mudou o traçado, o fantasma antigo atravessaria o morro
const calmo = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches; // o pedido do sistema vale até a pessoa escolher aqui
export const PADRAO = { volta: null, idioma: null, imagem: 'auto', som: true, musica: true, calmo }, IMAGENS = ['auto', 'baixa', 'media', 'alta'];

/** Só aceita uma volta que faça sentido: o arquivo pode ser de outra versão ou ter sido mexido. */
export function voltaValida(v) {
  if (v?.tracado !== TRACADO || !(v.tempo > 20 && v.tempo < 600) || !Array.isArray(v.traco)) return false;
  return Math.abs(v.traco.length - v.tempo * 10) < 4 && v.traco.every((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isInteger));
}
export function ler(onde) {
  let d = {}; try { d = JSON.parse((onde ?? globalThis.localStorage).getItem(CHAVE)) ?? {}; } catch { /* bloqueado ou estragado */ }
  if (d.versao > VERSAO) return { ...PADRAO, futuro: true }; // gravado por uma versão mais nova: joga sem recorde e não grava por cima
  const r = { ...PADRAO }; for (const k of Object.keys(PADRAO)) if (typeof d[k] === typeof PADRAO[k] && d[k] !== null) r[k] = d[k];
  if (typeof d.idioma === 'string') r.idioma = d.idioma; if (!IMAGENS.includes(r.imagem)) r.imagem = 'auto'; r.volta = voltaValida(d.volta) ? d.volta : null; return r;
}
export function gravar(dados, onde) {
  if (dados.futuro) return false;
  try { (onde ?? globalThis.localStorage).setItem(CHAVE, JSON.stringify({ ...dados, versao: VERSAO })); return true; } catch { return false; }
}
export const comTracado = (volta) => ({ ...volta, tracado: TRACADO });
