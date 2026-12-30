// Funções compartilhadas pelos executores da bancada.
import { readdirSync, existsSync, statSync, mkdtempSync, cpSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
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

/** Roda um programa e devolve { status, texto }, com limite de tempo. Com grupo, o limite também derruba os filhos (o Xvfb e o Godot dentro dele). */
export function rodar(cmd, args, ms, { grupo = false, ...opcoes } = {}) {
  return new Promise((ok) => {
    const p = spawn(cmd, args, { detached: grupo, ...opcoes }), partes = [];
    const t = setTimeout(() => {
      partes.push(`\npassou de ${ms / 1000} s`);
      if (grupo) { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* já saiu */ } } else p.kill('SIGKILL');
    }, ms);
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

/** Diz se uma mensagem do console do Chromium reprova a demo. O navegador completo pede /favicon.ico sozinho, e o endereço só aparece em location(). */
export function contaComoErro(m) {
  return m.type() === 'error' && !/\/favicon\.ico$/.test(m.location()?.url ?? '');
}

/** Monta um projeto de Godot limpo com a demo da skill. demo/override.cfg vai para a raiz: é o arquivo de ajustes que o próprio Godot lê por cima do project.godot. */
export function prepararProjetoGodot(dirSkill) {
  const proj = mkdtempSync(join(tmpdir(), 'forja-godot-'));
  cpSync(join(BANCADA, 'godot-projeto'), proj, { recursive: true });
  cpSync(join(dirSkill, 'demo'), join(proj, 'demo'), { recursive: true });
  const ajustes = join(dirSkill, 'demo', 'override.cfg');
  if (existsSync(ajustes)) copyFileSync(ajustes, join(proj, 'override.cfg'));
  return proj;
}

/** O Godot pode sair com 0 mesmo quando o script não compila ou a engine reclama, então as linhas de erro também contam. */
export function passouNoGodot({ status, texto }) {
  return status === 0 && !/^\s*(SCRIPT |SHADER |USER |USER SCRIPT )?ERROR:|Parse Error|Failed to load script/m.test(texto);
}

/** O caso reprovou de verdade? A saída também lista o que passou, então só conta a linha marcada como falha (ou a mensagem do assert, que só sai quando falha). */
export function reprovouPeloCaso(tipo, texto, caso) {
  const marca = { demo: /✗/, godot: /FALHOU|ERROR:/, bancada: /^\s*(not ok|✖)/, script: /^(?!.*(✓|\bOK\b|\bok\b))/ }[tipo];
  return texto.split('\n').some((l) => l.includes(caso) && marca.test(l));
}

const METODOS = ['forward_plus', 'mobile', 'gl_compatibility'];
/** Lê a linha "# render: forward_plus, mobile" de um teste_render.gd. Sem ela, roda só no Forward+. */
export function metodosDeRender(texto) {
  const pedidos = (/^#\s*render:\s*(.+)$/m.exec(texto)?.[1] ?? 'forward_plus').split(',').map((x) => x.trim());
  for (const m of pedidos) if (!METODOS.includes(m)) throw new Error(`método de render desconhecido: ${m}`);
  return pedidos;
}

/** Como abrir uma janela nesta máquina: direto, por Xvfb, ou null se não houver tela. */
export function comoAbrirJanela() {
  if (process.platform !== 'linux' || process.env.DISPLAY || process.env.WAYLAND_DISPLAY) return { cmd: null, args: [] };
  return spawnSync('xvfb-run', ['--help']).status === 0 ? { cmd: 'xvfb-run', args: ['-a', '-s', '-screen 0 640x360x24'] } : null;
}
