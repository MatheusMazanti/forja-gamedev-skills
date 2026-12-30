// Funções compartilhadas pelos executores da bancada.
import { readdirSync, readFileSync, existsSync, statSync, mkdtempSync, cpSync, copyFileSync, rmSync } from 'node:fs';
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

/** Lê nomes de skill e opções --chave valor / --chave. Opção desconhecida para tudo: aceita em silêncio, ela pareceria ter funcionado. */
export function lerArgs(argv, comValor = [], semValor = []) {
  const nomes = [], op = {}, sair = (m) => { console.error(`${m} Opções: ${[...comValor.map((k) => `--${k} <valor>`), ...semValor.map((k) => `--${k}`)].join('  ')}`); process.exit(2); };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { nomes.push(a); continue; }
    const k = a.slice(2);
    if (semValor.includes(k)) op[k] = true;
    else if (!comValor.includes(k)) sair(`Opção desconhecida: ${a}.`);
    else if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) sair(`Falta o valor de ${a}.`);
    else op[k] = argv[++i];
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

const abertos = new Set(), pastas = new Set();
/** Derruba o processo e os filhos dele (o Xvfb e o Godot dentro do xvfb-run, por exemplo). */
function derrubar(p) {
  if (process.platform === 'win32') { spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F']); return; }
  try { process.kill(-p.pid, 'SIGKILL'); } catch { /* já saiu */ }
}

/** Pasta temporária que some no fim, inclusive com Ctrl-C. */
export function pastaTemporaria(prefixo) {
  const dir = mkdtempSync(join(tmpdir(), prefixo));
  pastas.add(dir);
  return dir;
}
export function apagarPasta(dir) { rmSync(dir, { recursive: true, force: true }); pastas.delete(dir); }

for (const sinal of ['SIGINT', 'SIGTERM']) process.on(sinal, () => {
  for (const p of abertos) derrubar(p);
  for (const dir of [...pastas]) apagarPasta(dir);
  process.exit(130);
});

/** Roda um programa e devolve { status, texto }. No limite de tempo, derruba também os filhos e volta, mesmo que algum segure a saída aberta. */
export function rodar(cmd, args, ms, { folga = 10, ...opcoes } = {}) {
  return new Promise((ok) => {
    // No Linux, o timeout do sistema vai junto: se a bancada for morta à força, o programa não fica rodando para sempre.
    const comando = process.platform === 'linux' ? ['timeout', ['-k', '5', String(Math.ceil(ms / 1000) + folga), cmd, ...args]] : [cmd, args];
    const p = spawn(...comando, { ...opcoes, detached: process.platform !== 'win32' }), partes = [];
    abertos.add(p);
    let espera;
    const fim = (status) => { clearTimeout(limite); clearTimeout(espera); abertos.delete(p); ok({ status, texto: partes.join('') }); };
    const encerrar = (status) => { derrubar(p); p.stdout?.destroy(); p.stderr?.destroy(); fim(status); };
    const limite = setTimeout(() => { partes.push(`\npassou de ${ms / 1000} s`); encerrar(-1); }, ms);
    p.stdout.on('data', (d) => partes.push(d)); p.stderr.on('data', (d) => partes.push(d));
    p.on('error', (e) => { partes.push(e.message); fim(-1); });
    p.on('exit', (status) => { espera = setTimeout(() => encerrar(status ?? -1), 3000); }); // um filho esquecido não pode segurar a bancada
    p.on('close', (status) => fim(status ?? -1));
  });
}

/** Com que programa um script roda. Os que trazem a linha "# precisa: bpy" usam o Python do Blender (variável BPY); sem ele, devolve null. */
export function interpretador(arq) {
  if (arq.endsWith('.mjs')) return process.execPath;
  if (!arq.endsWith('.py')) return undefined;
  return /^# precisa: bpy\s*$/m.test(readFileSync(arq, 'utf8')) ? process.env.BPY ?? null : process.env.PYTHON ?? 'python3';
}

/** Fica com uma parte da lista: "2/3" é a segunda de três. Serve para dividir uma prova longa entre máquinas ou comandos. */
export function parteDe(lista, parte) {
  if (!parte) return lista;
  const [, i, n] = /^(\d+)\/(\d+)$/.exec(parte) ?? [];
  if (!n || +i < 1 || +i > +n) { console.error(`--parte precisa ser como 1/3, e veio ${parte}`); process.exit(2); }
  return lista.filter((_, k) => k % +n === +i - 1);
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
  const proj = pastaTemporaria('forja-godot-');
  cpSync(join(BANCADA, 'godot-projeto'), proj, { recursive: true });
  cpSync(join(dirSkill, 'demo'), join(proj, 'demo'), { recursive: true });
  const ajustes = join(dirSkill, 'demo', 'override.cfg');
  if (existsSync(ajustes)) copyFileSync(ajustes, join(proj, 'override.cfg'));
  return proj;
}

/** O Godot pode sair com 0 mesmo quando o script não compila, a engine reclama ou um quit(0) apaga o quit(1). Por isso a saída também conta: precisa ter OK e não ter FALHOU nem erro. */
export function passouNoGodot({ status, texto }) {
  return status === 0 && /^OK\b/m.test(texto) && !/^\s*FALHOU/m.test(texto) && !/^\s*(SCRIPT |SHADER |USER |USER SCRIPT )?ERROR:|Parse Error|Failed to load script/m.test(texto);
}

/** O caso reprovou de verdade? A saída também lista o que passou, então só conta a linha marcada como falha.
 *  Nos scripts, conta a mensagem do assert. O traceback também imprime a linha do código-fonte, que cita o caso mesmo quando o erro foi outro: essa não vale. */
export function reprovouPeloCaso(tipo, texto, caso, fonte = '') {
  if (tipo === 'script' && /^(SyntaxError|IndentationError|NameError|ReferenceError)\b/m.test(texto)) return false; // o estrago quebrou o arquivo, em vez de mudar o que ele faz
  if (tipo === 'godot' && /Parse Error|Failed to load script/.test(texto)) return false;
  if (tipo === 'godot-csharp' && /: error [A-Z]+\d+:/.test(texto)) return false; // não compilou: o teste nem rodou
  const doCodigo = new Set(fonte.split('\n').map((l) => l.trim()));
  const marca = { demo: /✗/, godot: /FALHOU|ERROR:/, unity: /^(?!\s*Passed )/, unreal: /FALHOU/, luau: /FALHOU/, 'godot-csharp': /^(?!\s*(Passed|OK)\b)/, bancada: /^\s*(not ok|✖)/, script: /^(?!.*(✓|\bOK\b|\bok\b))/ }[tipo];
  return texto.split('\n').some((l) => l.includes(caso) && marca.test(l) && !(tipo === 'script' && doCodigo.has(l.trim())));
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

/** Arquivos .js e .mjs que os textos de uma skill publicam como testados: Set de "demo/demo.js", "assets/jogo.mjs"... */
export function origensPublicadas(dirSkill) {
  const refs = join(dirSkill, 'references'), saida = new Set();
  const textos = [join(dirSkill, 'SKILL.md'), ...(existsSync(refs) ? readdirSync(refs, { recursive: true }).filter((f) => f.endsWith('.md')).map((f) => join(refs, f)) : [])];
  for (const f of textos) for (const [, origem] of readFileSync(f, 'utf8').matchAll(/^\s*(?:`{3,}|~{3,})\s*[\w#+-]+\s+(\S+\.m?js)#\S+\s*$/gm)) saida.add(origem);
  return saida;
}

/** Linhas de cada "// trecho: nome" ... "// fim: nome" de um arquivo: { nome: [[primeira, última], ...] }. As mesmas marcas de scripts/trechos.py. */
export function faixasDosTrechos(texto) {
  const abertos = {}, faixas = {};
  texto.split('\n').forEach((l, i) => {
    const m = /^\s*(?:\/\/|#|;|\/\*)\s*(trecho|fim):\s*([a-z0-9-]+)\s*(?:\*\/)?\s*$/.exec(l);
    if (m?.[1] === 'trecho') abertos[m[2]] = i + 2;
    else if (m && abertos[m[2]]) { (faixas[m[2]] ??= []).push([abertos[m[2]], i]); delete abertos[m[2]]; }
  });
  return faixas;
}

/** Quais linhas dos trechos publicados nunca rodaram, pela cobertura do V8. relatos: uma lista de "functions" por execução; basta uma ter rodado a linha. */
export function linhasSemRodar(texto, relatos) {
  const rodou = new Uint8Array(texto.length);
  for (const funcoes of relatos) {
    const conta = new Uint8Array(texto.length).fill(1);
    for (const f of funcoes) for (const r of f.ranges) conta.fill(r.count ? 1 : 0, r.startOffset, r.endOffset); // de fora para dentro: a faixa interna vale mais
    for (let i = 0; i < conta.length; i++) rodou[i] |= conta[i];
  }
  for (const m of texto.matchAll(/(?:^|\s)\/\*[\s\S]*?\*\//g)) if (m[0].includes('trecho:')) rodou.fill(0, m.index, m.index + m[0].length); // trecho dentro de comentário não roda
  const linhas = texto.split('\n'), comeco = [];
  linhas.reduce((n, l, i) => { comeco[i] = n; return n + l.length + 1; }, 0);
  return Object.entries(faixasDosTrechos(texto)).flatMap(([nome, fs]) => fs.flatMap(([a, b]) => {
    const paradas = [];
    for (let n = a; n <= b; n++) if ([...linhas[n - 1]].some((c, k) => /[^\s{}()[\];,]/.test(c) && !rodou[comeco[n - 1] + k])) paradas.push(n);
    return paradas.length ? [`trecho '${nome}': linha ${paradas.join(', ')} não rodou no teste (${linhas[paradas[0] - 1].trim().slice(0, 60)})`] : [];
  }));
}
