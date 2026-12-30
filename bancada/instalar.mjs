#!/usr/bin/env node
// Instala os plugins do zero, em uma pasta de usuário vazia, e usa o que ficou instalado. Não precisa de login nem gasta nada.
//   1. claude plugin validate no marketplace e em cada plugin
//   2. cada plugin instalado sozinho traz as skills dele
//   3. forja-completa traz todas as skills
//   4. os scripts rodam de dentro da pasta instalada, sem o repositório por perto
// Uso: node bancada/instalar.mjs        (CLAUDE=/caminho/claude se ele não estiver no PATH)
import { readFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { RAIZ, emParalelo, listarSkills, rodar, pastaTemporaria, apagarPasta } from './comum.mjs';

const claude = process.env.CLAUDE ?? (process.platform === 'win32' ? 'claude.cmd' : 'claude');
const plugins = readdirSync(join(RAIZ, 'plugins')).sort(), skills = listarSkills(), falhas = [];
const conferir = (ok, nome, detalhe = '') => { console.log(`${ok ? 'OK   ' : 'FALHA'} ${nome}${ok || !detalhe ? '' : `\n        ${detalhe.trim().split('\n').slice(-6).join('\n        ')}`}`); if (!ok) falhas.push(nome); };
const novaCasa = () => { const dir = pastaTemporaria('forja-casa-'); mkdirSync(join(dir, '.claude')); return dir; };
const chamar = (casa, ...args) => rodar(claude, args, 120000, { cwd: casa, shell: process.platform === 'win32', env: { ...process.env, HOME: casa, USERPROFILE: casa, CLAUDE_CONFIG_DIR: join(casa, '.claude') } });
/** Skills que chegaram ao cache: { nome, dir }. */
const instaladas = (casa) => {
  const cache = join(casa, '.claude', 'plugins', 'cache', 'forja');
  return !existsSync(cache) ? [] : readdirSync(cache).flatMap((p) => readdirSync(join(cache, p)).flatMap((v) => {
    const base = join(cache, p, v, 'skills');
    return existsSync(base) ? readdirSync(base).filter((n) => existsSync(join(base, n, 'SKILL.md'))).map((nome) => ({ nome, dir: join(base, nome) })) : [];
  }));
};

const versao = await rodar(claude, ['--version'], 30000, { shell: process.platform === 'win32' });
if (versao.status !== 0) { console.error('Claude Code não encontrado. Instale com npm install -g @anthropic-ai/claude-code'); process.exit(2); }
console.log(versao.texto.trim());

const casaValidar = novaCasa();
await emParalelo(['.', ...plugins.map((p) => join('plugins', p))], 4, async (p) => {
  const r = await chamar(casaValidar, 'plugin', 'validate', join(RAIZ, p));
  conferir(r.status === 0, `validate ${p}`, r.texto);
});
apagarPasta(casaValidar);

const instalar = async (plugin) => {
  const casa = novaCasa(), m = await chamar(casa, 'plugin', 'marketplace', 'add', RAIZ), i = await chamar(casa, 'plugin', 'install', `${plugin}@forja`);
  return { casa, texto: m.texto + i.texto, ok: m.status === 0 && i.status === 0 };
};
await emParalelo(plugins.filter((p) => p !== 'forja-completa'), 4, async (p) => {
  const { casa, texto, ok } = await instalar(p), tem = instaladas(casa).map((s) => s.nome).sort(), quer = skills.filter((s) => s.plugin === p).map((s) => s.nome).sort();
  conferir(ok && tem.join() === quer.join(), `instalar ${p}: ${tem.length} de ${quer.length} skills`, texto);
  apagarPasta(casa);
});

const { casa, texto, ok } = await instalar('forja-completa'), tudo = instaladas(casa);
conferir(ok && tudo.length === skills.length, `instalar forja-completa: ${tudo.length} de ${skills.length} skills`, texto);
const RODAR = { '.py': process.env.PYTHON ?? 'python3', '.mjs': process.execPath };
const scripts = tudo.flatMap(({ nome, dir }) => existsSync(join(dir, 'scripts')) ? readdirSync(join(dir, 'scripts')).filter((f) => RODAR[extname(f)]).map((f) => ({ nome, arq: join(dir, 'scripts', f), f })) : []);
const ruins = (await emParalelo(scripts, 4, async (s) => ({ ...s, r: await rodar(RODAR[extname(s.f)], [s.arq, '--teste'], 60000, { cwd: casa }) }))).filter((s) => s.r.status !== 0);
conferir(scripts.length > 0 && !ruins.length, `${scripts.length - ruins.length} de ${scripts.length} scripts rodam de dentro do plugin instalado`, ruins.map((s) => `${s.nome}/${s.f}: ${s.r.texto.trim().split('\n').at(-1)}`).join('\n'));
apagarPasta(casa);
console.log(falhas.length ? `\n${falhas.length} falha(s).` : '\nInstalação limpa conferida.');
process.exit(falhas.length ? 1 : 0);
