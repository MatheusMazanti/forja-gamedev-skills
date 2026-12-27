// Funções compartilhadas pelos executores da bancada.
import { readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const BANCADA = dirname(fileURLToPath(import.meta.url));
export const RAIZ = dirname(BANCADA);

/** Lista todas as skills do repositório: { nome, plugin, dir }. */
export function listarSkills() {
  const saida = [];
  const plugins = join(RAIZ, 'plugins');
  for (const plugin of readdirSync(plugins).sort()) {
    const base = join(plugins, plugin, 'skills');
    if (!existsSync(base)) continue;
    for (const nome of readdirSync(base).sort()) {
      const dir = join(base, nome);
      if (statSync(dir).isDirectory() && existsSync(join(dir, 'SKILL.md'))) saida.push({ nome, plugin, dir });
    }
  }
  return saida;
}

/** Lê nomes de skill e opções --chave valor / --chave da linha de comando. */
export function lerArgs(argv, comValor = []) {
  const nomes = [], op = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      op[k] = comValor.includes(k) ? argv[++i] : true;
    } else nomes.push(a);
  }
  return { nomes, op };
}

/** Executa fn(item) com no máximo n ao mesmo tempo e devolve os resultados na ordem original. */
export async function emParalelo(itens, n, fn) {
  const saida = new Array(itens.length);
  let prox = 0;
  await Promise.all(Array.from({ length: Math.min(n, itens.length) }, async () => {
    while (prox < itens.length) { const i = prox++; saida[i] = await fn(itens[i], i); }
  }));
  return saida;
}

/** Roda um programa e devolve { status, texto }, com limite de tempo. */
export function rodar(cmd, args, ms) {
  return new Promise((ok) => {
    const p = spawn(cmd, args), partes = [];
    const t = setTimeout(() => { partes.push(`\npassou de ${ms / 1000} s`); p.kill('SIGKILL'); }, ms);
    p.stdout.on('data', (d) => partes.push(d)); p.stderr.on('data', (d) => partes.push(d));
    p.on('error', (e) => { clearTimeout(t); ok({ status: -1, texto: e.message }); });
    p.on('close', (status) => { clearTimeout(t); ok({ status, texto: partes.join('') }); });
  });
}

/** Filtra as skills pedidas e falha alto quando um nome não existe. */
export function selecionar(nomes, op, temAlvo) {
  const todas = listarSkills();
  for (const n of nomes) if (!todas.some((s) => s.nome === n)) { console.error(`Skill não encontrada: ${n}`); process.exit(2); }
  if (!nomes.length && !op.todas) { console.error('Informe nomes de skills ou use --todas.'); process.exit(2); }
  const alvo = todas.filter((s) => (op.todas || nomes.includes(s.nome)) && temAlvo(s));
  if (nomes.length) for (const n of nomes) if (!alvo.some((s) => s.nome === n)) { console.error(`${n}: não tem demo deste tipo.`); process.exit(2); }
  return alvo;
}
