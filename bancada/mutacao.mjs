// O teste do teste: estraga o código em uma cópia do repositório e exige que o teste reprove pelo caso certo.
// Os estragos vêm de dois lugares, no mesmo formato:
//   bancada/defeitos/*.json   os defeitos da avaliação que já foram corrigidos (campo "testes")
//   bancada/mutantes/*.json   os outros: [{ skill, tipo, arquivo, caso, desfazer: [{ arquivo, de, para }] }]
import { readFileSync, writeFileSync, readdirSync, existsSync, cpSync, symlinkSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { availableParallelism } from 'node:os';
import { RAIZ, BANCADA, listarSkills, emParalelo, rodar, reprovouPeloCaso, interpretador, pastaTemporaria, apagarPasta } from './comum.mjs';

export const EXECUTAVEIS = { script: 'scripts.mjs', godot: 'godot.mjs', demo: 'visual.mjs', unity: 'csharp.mjs', unreal: 'cpp.mjs', luau: 'luau.mjs', 'godot-csharp': 'godot-csharp.mjs', bancada: null };
const skills = new Map(listarSkills().map((s) => [s.nome, s]));

/** Caminho do arquivo de um teste. Começando com "/", conta da raiz do repositório; senão, da pasta da skill. */
export const caminho = (d, arquivo) => arquivo.startsWith('/') ? join(RAIZ, arquivo) : join(skills.get(d.skill)?.dir ?? RAIZ, arquivo);

const lerPasta = (nome) => {
  const pasta = join(BANCADA, nome);
  return existsSync(pasta) ? readdirSync(pasta).filter((f) => f.endsWith('.json')).sort().flatMap((f) => JSON.parse(readFileSync(join(pasta, f), 'utf8')).map((d) => ({ ...d, plugin: f.slice(0, -5) }))) : [];
};
export const lerDefeitos = () => lerPasta('defeitos');
export const lerMutantes = () => lerPasta('mutantes');

/** Todos os estragos conhecidos, dos dois lugares. */
export const listarMutantes = () => [
  ...lerDefeitos().flatMap((d) => (d.testes ?? []).filter((t) => t.tipo in EXECUTAVEIS).map((t) => ({ ...t, id: d.id, skill: d.skill, plugin: d.plugin }))),
  ...lerPasta('mutantes')];

/** Problemas de forma de um estrago: o caso existe no teste e cada trecho a trocar aparece uma vez só. */
export function conferirMutante(m) {
  const teste = caminho(m, m.arquivo), problemas = [];
  if (m.skill && !skills.has(m.skill)) return [`skill inexistente: ${m.skill}`];
  if (!(m.tipo in EXECUTAVEIS)) return [`tipo de teste desconhecido: ${m.tipo}`];
  if (m.skill && !/^forja-gameplay-|^bancada$/.test(m.plugin ?? 'bancada') && skills.get(m.skill).plugin !== m.plugin && !['forja-unity', 'forja-unreal'].includes(m.plugin)) return [`${m.skill} é de ${skills.get(m.skill).plugin}, e está registrada em ${m.plugin}.json`];
  if (!existsSync(teste)) return [`arquivo inexistente: ${m.arquivo}`];
  if (!m.caso || !readFileSync(teste, 'utf8').includes(m.caso)) problemas.push(`${m.arquivo} não tem o caso "${m.caso}"`);
  if (!m.desfazer?.length) problemas.push(`o caso "${m.caso}" não diz como estragar o código`);
  for (const x of m.desfazer ?? []) {
    const alvo = caminho(m, x.arquivo), n = existsSync(alvo) ? readFileSync(alvo, 'utf8').split(x.de).length - 1 : 0;
    if (n !== 1) problemas.push(`desfazer em ${x.arquivo}: o trecho aparece ${n} vezes, precisa ser 1`);
    if (x.de === x.para) problemas.push(`desfazer em ${x.arquivo}: não troca nada`);
  }
  return problemas;
}

const nome = (m) => `${m.id ? `${m.id} ` : ''}${m.skill ?? 'bancada'} "${m.caso}"`;
/** O fim da saída, ou a parte da falha quando ela não está no fim. */
const fim = (texto, n) => {
  const linhas = texto.trim().split('\n'), i = linhas.findIndex((l) => l.startsWith('FALHA'));
  return linhas.slice(...(i >= 0 && i < linhas.length - n ? [i, i + n + 12] : [-n])).map((l) => `        ${l}`).join('\n');
};

/** Roda cada estrago em uma cópia. Devolve [{ caso, erro }] só com os que não provaram nada. */
export async function provar(casos) {
  const n = Math.min(casos.length, Math.max(2, availableParallelism() - 1)), falhas = [];
  const copias = Array.from({ length: n }, () => {
    const dir = pastaTemporaria('forja-mutante-');
    cpSync(RAIZ, dir, { recursive: true, filter: (f) => !/(^|[\\/])(\.git|node_modules|saida)$/.test(f) });
    if (existsSync(join(BANCADA, 'node_modules'))) symlinkSync(join(BANCADA, 'node_modules'), join(dir, 'bancada', 'node_modules'), 'junction');
    return dir;
  });
  const comando = (dir, m) => m.tipo === 'bancada' ? ['--test', join(dir, relative(RAIZ, caminho(m, m.arquivo)))]
    : [join(dir, 'bancada', EXECUTAVEIS[m.tipo]), m.skill, ...(m.tipo === 'script' ? ['--arquivo', m.arquivo.split('/').at(-1)] : m.tipo !== 'godot' ? [] : m.arquivo.endsWith('teste_render.gd') ? ['--so-render', '--exigir-render'] : ['--sem-render'])];
  const chave = (m) => comando('', m).join(' ');
  // Várias bancadas ao mesmo tempo: cada uma abre uma janela por vez, e o limite de tempo é folgado.
  const testar = (dir, m) => rodar(process.execPath, comando(dir, m), 600000, { env: { ...process.env, FORJA_JANELAS: '1' } });
  // Antes do estrago, o teste precisa passar. Sem isso, um teste quebrado ou que nem roda contaria como prova.
  const jaPassa = new Map(casos.map((m) => [chave(m), m]));
  await emParalelo([...jaPassa], n, async ([k, m]) => {
    const dir = copias.pop();
    let r = await testar(dir, m);
    if (r.status !== 0) { console.log(`REPETE ${m.skill ?? m.arquivo} (${m.tipo}): falhou com o código certo\n${fim(r.texto, 8)}`); r = await testar(dir, m); }
    copias.push(dir);
    jaPassa.set(k, r.status === 0);
    if (r.status !== 0) console.log(`FALHA ${/sem tela/.test(r.texto) ? 'precisa de tela: instale xvfb e mesa-vulkan-drivers' : 'o teste não passa nem com o código certo'}: ${m.skill ?? m.arquivo} (${m.tipo})\n${fim(r.texto, 8)}`);
  });
  await emParalelo(casos, n, async (m) => {
    if (!jaPassa.get(chave(m))) { falhas.push({ caso: m, erro: `sem prova: o teste "${m.caso}" não passa nem com o código certo` }); return; }
    const dir = copias.pop(), guardados = new Map();
    try {
      for (const x of m.desfazer) {
        const f = join(dir, relative(RAIZ, caminho(m, x.arquivo))), texto = readFileSync(f, 'utf8');
        if (!guardados.has(f)) guardados.set(f, texto);
        writeFileSync(f, texto.replace(x.de, () => x.para));
      }
      const teste = caminho(m, m.arquivo), estragado = readFileSync(join(dir, relative(RAIZ, teste)), 'utf8');
      const fonte = `${readFileSync(teste, 'utf8')}\n${estragado}`, vale = (x) => x.status !== 0 && x.status !== 2 && reprovouPeloCaso(m.tipo, x.texto, m.caso, fonte);
      let r = await testar(dir, m);
      if (r.status !== 0 && !vale(r)) { console.log(`REPETE ${nome(m)}: reprovou por outro motivo`); r = await testar(dir, m); } // a engine pode cair sozinha; a segunda vez tem de reprovar pelo caso
      const reprovou = r.status !== 0 && r.status !== 2, certo = vale(r);
      if (certo) { console.log(`OK    reprova com o código estragado: ${nome(m)}`); return; }
      console.log(`FALHA ${reprovou ? 'reprovou por outro motivo' : r.status === 2 ? 'o teste nem rodou' : 'passou com o código estragado'}: ${nome(m)}${r.status === 0 ? '' : `\n${fim(r.texto, 12)}`}`);
      falhas.push({ caso: m, erro: `o teste "${m.caso}" não pega o estrago` });
    } finally {
      for (const [f, texto] of guardados) writeFileSync(f, texto);
      copias.push(dir);
    }
  });
  for (const dir of copias) apagarPasta(dir);
  console.log(`\n${casos.length - falhas.length}/${casos.length} testes reprovam com o código estragado.`);
  return falhas;
}

/** O --mutante de godot.mjs e scripts.mjs: confere a forma, exige um estrago por arquivo de teste e prova todos. Devolve o código de saída. */
export async function modoMutante(tipo, alvo, arquivosDe) {
  const casos = listarMutantes().filter((m) => m.tipo === tipo && alvo.some((s) => s.nome === m.skill) && !(tipo === 'script' && existsSync(caminho(m, m.arquivo)) && interpretador(caminho(m, m.arquivo)) === null));
  const erros = casos.flatMap((m) => conferirMutante(m).map((p) => `${nome(m)}: ${p}`));
  for (const s of alvo) for (const f of arquivosDe(s)) if (!casos.some((m) => m.skill === s.nome && m.arquivo === f)) erros.push(`${s.nome}: nenhum mutante para ${f}. Sem ele, um teste vazio passaria. Registre em bancada/mutantes/${s.plugin}.json`);
  if (erros.length) { console.log(erros.map((e) => `ERRO  ${e}`).join('\n')); return 1; }
  return (await provar(casos)).length ? 1 : 0;
}
