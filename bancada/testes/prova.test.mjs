// O validador cobra a promessa? Cada caso estraga uma coisa em uma cópia e exige a reclamação certa.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RAIZ, linhasSemRodar, rodar, pastaTemporaria, apagarPasta } from '../comum.mjs';

const PYTHON = process.env.PYTHON ?? 'python3', NORMAL = 'plugins/forja-materiais/skills/normal-maps';
let copia;
before(() => {
  copia = pastaTemporaria('forja-prova-');
  for (const p of ['plugins', 'scripts', 'bancada', '.claude-plugin', 'docs']) cpSync(join(RAIZ, p), join(copia, p), { recursive: true, filter: (f) => !/(^|[\\/])(node_modules|saida)$/.test(f) });
});
after(() => apagarPasta(copia));

/** Aplica as trocas na cópia, roda o comando e desfaz. Devolve { status, texto }. */
async function comEstrago(trocas, cmd, ...args) {
  const guardados = trocas.map(([arq, trocar]) => { const f = join(copia, arq), texto = readFileSync(f, 'utf8'), novo = trocar(texto); assert.notEqual(novo, texto, `a troca não mudou ${arq}`); writeFileSync(f, novo); return [f, texto]; });
  try { return await rodar(cmd, args.map((a) => a.startsWith('scripts/') || a.startsWith('bancada/') ? join(copia, a) : a), 180000, { cwd: copia, env: { ...process.env, PYTHONUTF8: '1' } }); } finally { for (const [f, texto] of guardados) writeFileSync(f, texto); }
}
const validar = (...trocas) => comEstrago(trocas, PYTHON, 'scripts/validar.py');
const reclama = async (esperado, ...trocas) => { const r = await validar(...trocas); assert.equal(r.status, 1); assert.match(r.texto, esperado); };
const trocar = (de, para) => (t) => t.replace(de, () => para);

test('G02: trecho adulterado no SKILL.md ou no arquivo testado reprova', async () => {
  const diferente = /normal-maps: SKILL\.md:\d+: o bloco é diferente de demo\/demo\.js#normal/;
  await reclama(diferente, [`${NORMAL}/SKILL.md`, trocar('px[i + 3] = 255;', 'px[i + 3] = 0;')]);
  await reclama(diferente, [`${NORMAL}/demo/demo.js`, trocar('px[i + 3] = 255;', 'px[i + 3] = 0;')]);
  await reclama(/normal-maps: SKILL\.md, 'Código \/ Three\.js \(testado na demo\)': bloco sem origem em seção que se diz testada/, [`${NORMAL}/SKILL.md`, trocar('```js demo/demo.js#normal', '```js')]);
  await reclama(/demo\/demo\.js não marca o trecho 'normal'/, [`${NORMAL}/demo/demo.js`, (t) => t.replace('// trecho: normal\n', '').replace('// fim: normal\n', '')]);
});

test('G02: o bloco adulterado não escapa por ter a cerca escrita de outro jeito', async () => {
  const adulterado = (abre, fecha) => (t) => { const i = t.indexOf('```js demo/demo.js#normal'), f = t.indexOf('\n```', i); return t.slice(0, i) + abre + t.slice(i + '```js demo/demo.js#normal'.length, f).replace('= 255;', '= 0;') + `\n${fecha}` + t.slice(f + 4); };
  for (const [abre, fecha] of [['~~~js demo/demo.js#normal', '~~~'], ['```js\tdemo/demo.js#normal', '```'], [' ```js demo/demo.js#normal', ' ```'], ['````js demo/demo.js#normal', '````']])
    await reclama(/o bloco é diferente de demo\/demo\.js#normal/, [`${NORMAL}/SKILL.md`, adulterado(abre, fecha)]);
  for (const lingua of ['javascript', 'JS', 'gd', 'c#', 'hlsl', 'rust', '']) // toda linguagem de jogo conta, e bloco sem linguagem também
    await reclama(/bloco sem origem em seção que se diz testada/, [`${NORMAL}/SKILL.md`, trocar('```js demo/demo.js#normal', `\`\`\`${lingua}`)]);
  await reclama(/não combina com o arquivo/, [`${NORMAL}/SKILL.md`, trocar('```gdscript demo/teste_render.gd#relevo', '```js demo/teste_render.gd#relevo')]);
  await reclama(/o bloco aberto na linha \d+ não fecha/, [`${NORMAL}/SKILL.md`, (t) => t + '\n```js\nx\n']);
});

test('marca errada, data trocada e referência incompleta viram mensagem, e não traceback', async () => {
  await reclama(/normal-maps: SKILL\.md:\d+: demo\/teste_render\.gd: trecho sem fim: relevo/, [`${NORMAL}/demo/teste_render.gd`, trocar('\t# fim: relevo\n', '')]);
  await reclama(/steam-release: .*data inválida: 12\/30\/2026/, ['plugins/forja-lancamento/skills/steam-release/SKILL.md', (t) => `${t}\nPágina aberta em 12/30/2026.\n`]);
  const web = 'plugins/forja-gameplay/skills/character-controller/references/web.md';
  await reclama(/references\/web\.md: a primeira linha depois do título precisa ser/, [web, trocar('**Prova:** ', 'Prova: ')]);
  await reclama(/references\/web\.md: link quebrado: \.\.\/scripts\/nada\.mjs/, [web, trocar('](../scripts/plataforma.mjs)', '](../scripts/nada.mjs)')]);
});

test('G02: trecho publicado que não rodou na demo é denunciado', () => {
  const texto = '// trecho: a\nexport function roda() { return 1; }\nfunction parada() {\n  return 2;\n}\n// fim: a\n', i = texto.indexOf('function parada');
  const funcoes = [{ ranges: [{ startOffset: 0, endOffset: texto.length, count: 1 }] }, { ranges: [{ startOffset: i, endOffset: texto.indexOf('\n// fim'), count: 0 }] }];
  assert.match(linhasSemRodar(texto, [funcoes]).join(), /trecho 'a': linha 3, 4 não rodou/);
  assert.deepEqual(linhasSemRodar(texto, [funcoes, [{ ranges: [{ startOffset: 0, endOffset: texto.length, count: 1 }] }]]), []);
});

test('G03: teste vazio reprova, no Godot e nos scripts', async () => {
  const vazio = 'extends SceneTree\n\nfunc _initialize() -> void:\n\tprint("OK")\n\tquit(0)\n';
  await reclama(/normal-maps: demo\/teste_render\.gd precisa da linha '# mede: /, [`${NORMAL}/demo/teste_render.gd`, () => vazio]);
  await reclama(/diz que mede pixels, mas não usa nenhuma chamada que meça isso/, [`${NORMAL}/demo/teste_render.gd`, () => `# mede: pixels\n${vazio}`]);
  // Comentário que cita a medição, ou mutante que muda só a condição do próprio teste, não enganam.
  await reclama(/diz que mede pixels, mas não usa nenhuma chamada/, [`${NORMAL}/demo/teste_render.gd`, () => `# mede: pixels\n# get_image( é o que mede\n${vazio}`]);
  await reclama(/demo\/teste_render\.gd não tem mutante no código ensinado/, ['bancada/defeitos/forja-materiais.json', (t) => JSON.stringify(JSON.parse(t).filter((d) => d.id !== 'D69'))],
    ['bancada/mutantes/forja-materiais.json', (t) => JSON.stringify([...JSON.parse(t).filter((m) => m.skill !== 'normal-maps'), { skill: 'normal-maps', tipo: 'godot', arquivo: 'demo/teste_render.gd', caso: 'o relevo aparece na luz rasante', desfazer: [{ arquivo: 'demo/teste_render.gd', de: 'if com_relevo < 4.0 * liso:', para: 'if true:' }] }])]);
  let r = await comEstrago([[`${NORMAL}/demo/teste_render.gd`, () => vazio]], process.execPath, 'bancada/defeitos.mjs', 'D69');
  assert.equal(r.status, 1); assert.match(r.texto, /não tem o caso "profundidade do relevo no Godot"/);
  r = await comEstrago([['plugins/forja-gameplay/skills/enemy-ai/scripts/inimigo.mjs', (t) => t.replace(/a morte no aviso não devolveu a vez/g, '')]], process.execPath, 'bancada/scripts.mjs', 'enemy-ai', '--mutante');
  assert.equal(r.status, 1); assert.match(r.texto, /não tem o caso "a morte no aviso não devolveu a vez"/);
});

test('G03: trecho de Godot sem nenhum mutante dentro reprova', async () => {
  await reclama(/nenhum mutante estraga o trecho demo\/teste_render\.gd#relevo/, ['bancada/mutantes/forja-materiais.json', () => '[]'],
    ['bancada/defeitos/forja-materiais.json', (t) => JSON.stringify(JSON.parse(t).filter((d) => d.id !== 'D69'))]);
});

test('G03: mutante com tipo ou skill que não existe é denunciado', async () => {
  const com = (m) => comEstrago([['bancada/mutantes/forja-materiais.json', (t) => JSON.stringify([...JSON.parse(t), m])]], process.execPath, 'bancada/defeitos.mjs');
  const base = { skill: 'normal-maps', tipo: 'godot', arquivo: 'demo/teste_render.gd', caso: 'o relevo aparece na luz rasante', desfazer: [{ arquivo: 'demo/teste_render.gd', de: 'ruido.frequency = 0.03', para: 'ruido.frequency = 0.3' }] };
  assert.match((await com({ ...base, tipo: 'godo' })).texto, /tipo de teste desconhecido: godo/);
  assert.match((await com({ ...base, skill: 'normal-mapas' })).texto, /skill inexistente: normal-mapas/);
});

test('G01: bancada/ sem aviso, ou abrindo o Verifique, reprova', async () => {
  await reclama(/normal-maps: .*manda usar bancada\/ sem dizer que ela só existe no repositório da Forja/, [`${NORMAL}/SKILL.md`, trocar('No repositório da Forja (a pasta `bancada/` não vem com o plugin):', 'Rode')]);
  await reclama(/normal-maps: 'Verifique' precisa começar por algo que funciona no projeto da pessoa/, [`${NORMAL}/SKILL.md`, trocar('## Verifique\n', '## Verifique\n\nNo repositório da Forja, `node bancada/visual.mjs normal-maps`.\n')]);
  await reclama(/normal-maps: .*(?:bloco manda usar bancada\/|'Verifique' precisa começar)/, [`${NORMAL}/SKILL.md`, trocar('## Verifique\n', '## Verifique\n\n```bash\nnode bancada/visual.mjs normal-maps\n```\n')]);
});

test('G07: Unity ou Unreal sem o aviso de não executado reprova', () =>
  reclama(/normal-maps: .*fala de Unity ou Unreal sem 'não executado aqui/, [`${NORMAL}/SKILL.md`, trocar('### Unity e Unreal (não executado aqui; confirme na sua versão)', '### Unity e Unreal')]));

test('G08: selo fonte sem link ou sem data reprova', async () => {
  const steam = 'plugins/forja-lancamento/skills/steam-release/SKILL.md', falta = /steam-release: selo 'fonte' sem link e data juntos/;
  await reclama(falta, [steam, (t) => t.replace(/abert([oa]s?) em \d\d\/\d\d\/\d{4}/g, 'abert$1 há pouco')]);
  await reclama(falta, [steam, (t) => t.replace(/https?:\/\//g, '')]);
});

test('G09: skill sem pedidos de ativação, ou pedido copiado da descrição, reprova', async () => {
  const arq = 'bancada/ativacao/pedidos.json', rodada = (t) => comEstrago([[arq, t]], process.execPath, 'bancada/ativacao.mjs');
  let r = await rodada((t) => JSON.stringify(JSON.parse(t).filter((p) => !(p.espera === 'save-system' && p.tipo === 'direto'))));
  assert.equal(r.status, 1); assert.match(r.texto, /save-system: menos de 3 pedidos diretos/);
  r = await rodada((t) => JSON.stringify(JSON.parse(t).map((p) => p.id === 'steam-release-1' ? { ...p, pedido: 'me diz quanto tempo leva para publicar isso' } : p)));
  assert.equal(r.status, 1); assert.match(r.texto, /copia "quanto tempo leva para publicar" da descrição de steam-release/);
});
