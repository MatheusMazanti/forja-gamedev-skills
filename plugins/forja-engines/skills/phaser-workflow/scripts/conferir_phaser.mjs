#!/usr/bin/env node
// Lê um projeto de Phaser e aponta: código da versão errada, ouvinte que vaza na troca de cena e ajuste que falha em silêncio.
// Uso: node conferir_phaser.mjs <pasta do projeto> [--migrar]     node conferir_phaser.mjs --teste
//   --migrar  o código veio do Phaser 3 e vai para o 4: acusa também o que existe nos dois com sentido diferente.
// Sai com 1 se houver ERRO. AVISO não reprova. É leitura de texto: não roda o jogo e não acha tudo.
import { readdirSync, readFileSync, existsSync, statSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, relative, dirname, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

/** O que o Phaser 4 tirou. api: o caminho que existia no 3.90.0 e não existe no 4.3.0. */
export const SUMIU = [
  { er: /\.(?:preFX|postFX)\b/, api: 'GameObjects.Components.FX', troca: 'enableFilters() e depois filters.internal (era preFX) ou filters.external (era postFX); a câmera já tem filters' },
  { er: /\.(?:setPipeline|setPostPipeline|resetPipeline)\s*\(/, api: 'GameObjects.Sprite.prototype.setPipeline', troca: "setLighting(true) no lugar de 'Light2D'; filtro no lugar do resto" },
  { er: /\brenderer\.pipelines\b|\bPipelines?\.(?:\w+Pipeline)\b/, api: 'Renderer.WebGL.Pipelines', troca: 'render nodes, com render.renderNodes na configuração' },
  { er: /\b(?:createBitmapMask\s*\(|BitmapMask\b)/, api: 'Display.Masks.BitmapMask', troca: 'filters.internal.addMask() ou filters.external.addMask()' },
  { er: /\bGeom\.Point\b/, api: 'Geom.Point', troca: 'Phaser.Math.Vector2' },
  { er: /\bStructs\.Set\b/, api: 'Structs.Set', troca: 'o Set do JavaScript' },
  { er: /\bchildren\.(?:iterate|iterateLocal|contains|getArray)\s*\(/, api: 'Structs.Set', troca: 'group.getChildren(), que devolve uma lista, ou group.contains()' },
  { er: /\badd\.(?:mesh|plane)\s*\(/, api: 'GameObjects.Mesh', troca: 'this.add.mesh2d(), do 4.2 em diante' },
  { er: /\bload\.obj\s*\(/, api: 'Loader.FileTypes.OBJFile', troca: 'nada: o Phaser 4 não lê OBJ' },
  { er: /\btextures\.generate\s*\(/, api: 'Create', troca: 'graphics.generateTexture()' },
  { er: /\.(?:beginDraw|batchDraw|batchDrawFrame|endDraw)\s*\(/, api: 'Textures.DynamicTexture.prototype.beginDraw', troca: 'draw() ou stamp(), e render() no fim' },
  { er: /\.setOutlineStyle\s*\(/, api: 'GameObjects.Grid.prototype.setOutlineStyle', troca: 'setStrokeStyle()' },
  { er: /\bfrom\s*['"]phaser\/|\brequire\(\s*['"]phaser\/|\bimport\s*\(?\s*['"]phaser\//, troca: "importe de 'phaser': o pacote do 4 não abre os arquivos de dist/ e src/" },
  { er: /\.setTintFill\s*\(/, troca: 'setTint(cor).setTintMode(Phaser.TintModes.FILL): o do 4 só escreve no console e devolve undefined' },
  // daqui para baixo, nada quebra: o jogo segue errado
  { er: /\b(?:children|bodies|staticBodies)\.entries\b(?!\s*\()/, cala: true, troca: 'getChildren() ou [...children]: em um Set do JavaScript, entries é uma função, entries.length é 0 e o laço não roda' },
  { er: /\bMath\.PI2\b/, api: 'Math.PI2', cala: true, troca: 'Phaser.Math.TAU: PI2 é undefined, e a conta vira NaN' },
  { er: /\.tintFill\s*=(?!=)/, cala: true, troca: 'setTintMode(Phaser.TintModes.FILL): tintFill virou uma propriedade que ninguém lê' },
  { er: /\.setMask\s*\(|\bcreateGeometryMask\s*\(/, cala: true, troca: 'filters.external.addMask(): no WebGL, setMask só avisa no console, e o objeto aparece inteiro' },
];
/** Existe nos dois, com outro sentido. Só com --migrar: em código escrito para o 4, está certo. */
export const MUDOU = [
  { er: /\bMath\.TAU\b/, cala: true, troca: 'Phaser.Math.PI_OVER_2: TAU valia um quarto de volta no 3 e vale uma volta inteira no 4' },
  { er: /\badd\.shader\s*\(/, troca: 'add.shader(config, x, y, largura, altura, texturas): o primeiro argumento virou um objeto' },
];
/** O que só existe no 4. */
export const NOVO = [
  { er: /\.enableFilters\s*\(|\bfilters\.(?:internal|external)\b/, api: 'GameObjects.Sprite.prototype.enableFilters', troca: 'preFX e postFX' },
  { er: /\.setLighting\s*\(/, api: 'GameObjects.Sprite.prototype.setLighting', troca: "setPipeline('Light2D')" },
  { er: /\bTintModes\b|\.setTintMode\s*\(/, api: 'TintModes', troca: 'setTintFill(cor)' },
  { er: /\badd\.(?:mesh2d|tilemapGPULayer|spriteGPULayer)\s*\(/, api: 'GameObjects.Mesh2D', troca: 'mesh ou uma camada comum' },
  { er: /\bMath\.PI_OVER_2\b/, api: 'Math.PI_OVER_2', troca: 'Phaser.Math.TAU, que no 3 é um quarto de volta' },
];

/** Apaga os comentários e mantém as linhas no lugar. */
export function semComentarios(t) {
  let s = '', aspas = '';
  for (let i = 0; i < t.length; i++) {
    const c = t[i], d = t[i + 1];
    if (aspas) { s += c; if (c === '\\') s += t[++i] ?? ''; else if (c === aspas || (c === '\n' && aspas !== '`')) aspas = ''; continue; }
    if (c === '/' && (d === '/' || d === '*')) {
      const fim = t.indexOf(d === '/' ? '\n' : '*/', i + 2), ate = fim < 0 ? t.length : fim + (d === '*' ? 2 : 0);
      s += t.slice(i, ate).replace(/[^\n]/g, ' '); i = ate - 1; continue;
    }
    if (c === '"' || c === "'" || c === '`') aspas = c;
    s += c;
  }
  return s;
}

/** A versão instalada vale mais do que a pedida, e a pedida mais do que a do endereço no HTML. */
export function versaoDoPhaser(raiz) {
  const ler = (f) => (existsSync(join(raiz, f)) ? readFileSync(join(raiz, f), 'utf8') : null);
  const instalado = ler('node_modules/phaser/package.json'), pacote = JSON.parse(ler('package.json') ?? '{}');
  if (instalado) return { versao: JSON.parse(instalado).version, de: 'node_modules' };
  const pedida = /\d+(?:\.\d+)*/.exec({ ...pacote.devDependencies, ...pacote.dependencies }.phaser ?? '')?.[0];
  if (pedida) return { versao: pedida, de: 'package.json, sem npm install' };
  const cdn = /phaser(?:@|\/)v?(\d+(?:\.\d+)*)/.exec(ler('index.html') ?? '')?.[1];
  return cdn ? { versao: cdn, de: 'index.html' } : null;
}

const FORA = /^(?:node_modules|dist.*|build|public|coverage|android|ios|\..+)$/;
function* arquivos(dir) {
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, f.name);
    if (f.isDirectory()) { if (!FORA.test(f.name)) yield* arquivos(abs); }
    else if (/^\.(?:[cm]?[jt]s|[jt]sx|html)$/.test(extname(f.name)) && !/\.min\.js$|\.d\.ts$/.test(f.name) && statSync(abs).size < 1e6) yield abs;
  }
}

/** Emissores que vivem mais do que a cena. this.input, this.load, this.time, this.tweens e this.physics.world se limpam sozinhos. */
const VIVE_MAIS = /^(?:this\.(?:sys\.)?(?:events|scale|sound|textures|anims)|this\.(?:sys\.)?(?:game\.)?(?:registry\.events|scale|events|sound)|this\.input\.manager\.events|(?!this\.)[\w$]+\.events|this\.scene\.get\([^()]*\)\.events)$/;

export function conferir(raiz, { migrar = false } = {}) {
  const achado = versaoDoPhaser(raiz), quatro = migrar || Number.parseInt(achado?.versao ?? '4') >= 4, problemas = [];
  const textos = [...arquivos(raiz)].map((abs) => ({ nome: relative(raiz, abs).replaceAll('\\', '/'), t: semComentarios(readFileSync(abs, 'utf8')) }));
  const tudo = textos.map((x) => x.t).join('\n');
  const proprios = new Set([...tudo.matchAll(/^(?:export\s+)?(?:const|let|var)\s+([\w$]+)[^=\n]{0,80}=\s*new\s+(?:[\w$]+\.){0,3}EventEmitter\b/gm)].map((m) => m[1])); // o EventBus do projeto, criado fora das cenas
  const acusar = (nivel, { nome, t }, i, texto) => problemas.push({ nivel, onde: `${nome}:${t.slice(0, i).split('\n').length}`, texto });
  const cadaVez = (t, er) => t.matchAll(new RegExp(er.source, `${er.flags.replace('g', '')}g`));

  for (const a of textos) {
    for (const r of quatro ? [...SUMIU, ...(migrar ? MUDOU : [])] : NOVO)
      for (const m of cadaVez(a.t, r.er)) acusar('ERRO', a, m.index, `${m[0].trim().replace(/\s*\($/, '()')} ${quatro ? (MUDOU.includes(r) ? 'mudou no Phaser 4' : r.cala ? 'falha em silêncio no Phaser 4' : 'não funciona no Phaser 4') : 'só existe no Phaser 4'}. Use ${r.troca}`);
    if (quatro && /\.renderTexture\s*\(|\baddDynamicTexture\s*\(/.test(a.t) && /\.(?:draw|stamp|repeat|erase)\s*\(/.test(a.t) && !/\.render\s*\(/.test(a.t))
      acusar('ERRO', a, a.t.search(/\.renderTexture\s*\(|\baddDynamicTexture\s*\(/), 'textura desenhada sem render(): no Phaser 4 ela fica vazia, sem aviso');

    if (/\bextends\s+(?:Phaser\.)?Scene\b|\bcreate\s*(?:\(|:\s*function)/.test(a.t)) {
      for (const m of a.t.matchAll(/\.on\(\s*([^,()]+),/g)) {
        const emissor = /(?:[\w$]+\.)*[\w$]+(?:\([^()]*\))?(?:\.[\w$]+)*$/.exec(a.t.slice(Math.max(0, m.index - 90), m.index))?.[0] ?? '', evento = m[1].trim();
        const desliga = [`${emissor}.off(${evento}`, `${emissor}.removeListener(${evento}`, `${emissor}.removeAllListeners(`];
        if ((VIVE_MAIS.test(emissor) || proprios.has(emissor)) && !desliga.some((x) => a.t.replace(/\(\s+/g, '(').includes(x))) acusar('ERRO', a, m.index, `${emissor}.on(${evento}) não é desligado: a cena que reinicia soma mais um ouvinte. Use ligar(), de ponte.mjs, ou off() no 'shutdown'`);
      }
      for (const m of a.t.matchAll(/\b(window|document|globalThis)\.addEventListener\(\s*([^,]+),/g))
        if (!a.t.includes(`${m[1]}.removeEventListener(${m[2]}`)) acusar('ERRO', a, m.index, `${m[1]}.addEventListener(${m[2].trim()}) não é desligado no 'shutdown'`);
    }
    for (const m of a.t.matchAll(/\.launch\(\s*(['"`])([^'"`]+)\1/g)) {
      const dela = textos.find((x) => new RegExp(`(?:super\\(\\s*|key:\\s*)['"\`]${m[2].replace(/[^\w-]/g, '.')}['"\`]`).test(x.t));
      if (!new RegExp(`\\.stop\\(\\s*['"\`]${m[2].replace(/[^\w-]/g, '.')}['"\`]`).test(tudo) && !/\bscene\.stop\(\s*\)/.test(dela?.t ?? '')) acusar('AVISO', a, m.index, `ninguém para a cena '${m[2]}': start e restart param só a cena que os chama, e ela continua na tela`);
    }
    const just = a.t.search(/\bJustDown\s*\(/);
    if (just >= 0) acusar('AVISO', a, just, "JustDown perde o toque que começa e acaba entre dois quadros. Use tecla.on('down') e gaste o aperto no passo");
    if (/\bphysics\.add\.(?:group|staticGroup)\s*\(/.test(a.t)) for (const m of a.t.matchAll(/\.killAndHide\s*\(/g)) acusar('AVISO', a, m.index, 'killAndHide esconde e deixa o corpo de física ligado. Use disableBody(true, true)');
    const fit = a.t.search(/\bScale\.(?:FIT|EXPAND)\b/);
    if (fit >= 0 && /\bpixelArt\s*:\s*true/.test(a.t) && !/\bsnap\b/.test(a.t)) acusar('AVISO', a, fit, 'pixelArt com FIT e sem snap: os pixels saem com larguras diferentes');
  }
  if (/\bthis\.load\.\w+\s*\(/.test(tudo) && !/['"`](?:filecomplete|addfile)\b|\bfaltantes\s*\(/.test(tudo)) problemas.push({ nivel: 'AVISO', onde: 'projeto', texto: 'nada confere se os arquivos chegaram. loaderror não cobre o servidor que devolve uma página com 200; use faltantes(), de ponte.mjs' });
  return { versao: achado, problemas };
}

async function testar() {
  const falhas = [], certo = (ok, caso, detalhe = '') => { if (!ok) falhas.push(`${caso}${detalhe && `: ${detalhe}`}`); };
  const modelo = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'modelo');
  const { ligar, faltantes, contarSobras } = await import('../assets/modelo/src/ponte.mjs');
  const { AJUSTE, DT, lerTiled, novo, passo } = await import('../assets/modelo/src/sim/partida.mjs');
  const { EventEmitter } = await import('node:events');

  // O conferidor
  const pasta = mkdtempSync(join(tmpdir(), 'forja-phaser-'));
  const projeto = (nome, textos) => { const d = join(pasta, nome); for (const [f, t] of Object.entries(textos)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); } return d; };
  const no4 = { 'package.json': '{"dependencies":{"phaser":"^4.3.0"}}' }, no3 = { 'package.json': '{"dependencies":{"phaser":"~3.90.0"}}' };
  const ver = (textos, op) => conferir(projeto(`p${Math.random()}`, textos), op).problemas.map((p) => `${p.nivel} ${p.onde} ${p.texto}`);
  const cena = (corpo) => `import Phaser from 'phaser';\nexport class A extends Phaser.Scene { create() {\n${corpo}\n} }`;
  try {
    const antigos = ['s.preFX.addGlow()', 'cam.postFX.addBloom()', "s.setPipeline('Light2D')", 'renderer.pipelines.get("x")', 's.createBitmapMask()', 'new Phaser.Geom.Point(1, 2)', 'new Phaser.Structs.Set()', 'g.children.iterate(f)', 'this.add.mesh(0, 0)', "this.load.obj('a')", "this.textures.generate('a', {})", 'rt.beginDraw()', 'grade.setOutlineStyle(1)', "import('phaser/dist/phaser.js')", 's.setTintFill(1)', 'g.children.entries.length', 'Phaser.Math.PI2', 's.tintFill = true', 's.setMask(m)'];
    certo(antigos.length >= SUMIU.length, 'toda regra tem um exemplo');
    for (const x of antigos) { const r = ver({ ...no4, 'src/a.js': `// x\nconst a = () => ${x};` }).filter((l) => l.startsWith('ERRO')); certo(r.length === 1 && r[0].includes('src/a.js:2 '), 'não acusou o que o Phaser 4 tirou', `${x} deu ${JSON.stringify(r)}`); }
    for (const r of SUMIU) certo(antigos.some((x) => r.er.test(x)), 'regra sem exemplo', r.er.source);
    certo(!ver({ ...no3, 'src/a.js': antigos.join(';\n') }).some((l) => l.includes('Phaser 4')), 'reclamou de código do Phaser 3 em projeto do 3');
    certo(ver({ ...no3, 'src/a.js': 's.enableFilters(); s.setLighting(true)' }).length === 2, 'não acusou código do 4 em projeto do 3');
    certo(ver({ ...no3, 'src/a.js': 's.setTintFill(1)' }, { migrar: true }).length === 1, '--migrar não olhou o projeto do 3 como se fosse para o 4');
    certo(!ver({ ...no4, 'src/a.js': 'Phaser.Math.TAU' }).length && ver({ ...no4, 'src/a.js': 'Phaser.Math.TAU' }, { migrar: true }).length === 1, 'TAU só é erro para quem vem do 3');
    certo(!ver({ ...no4, 'src/a.js': '// s.preFX\n/* s.setTintFill(1) */ const u = "http://x"; for (const x of g.children.entries()) f(x);' }).length, 'reclamou de comentário ou de entries()');
    certo(!ver({ ...no4, 'node_modules/x/a.js': 's.preFX', 'dist/a.js': 's.preFX' }).length, 'leu node_modules ou dist');
    certo(ver({ ...no4, 'src/a.js': "const rt = this.add.renderTexture(0, 0); rt.draw('x')" }).length === 1 && !ver({ ...no4, 'src/a.js': "const rt = this.add.renderTexture(0, 0); rt.draw('x').render()" }).length, 'textura desenhada sem render()');

    const vaza = (corpo) => ver({ ...no4, 'src/a.js': cena(corpo) }).filter((l) => l.includes('não é desligado')).length;
    for (const x of ["this.scale.on('resize', this.f)", "this.registry.events.on('changedata', f, this)", "this.game.events.on('hidden', f)", "this.events.on('gol', f)", "jogo.events.on('fato', f)", "this.scene.get('Jogo').events.on('fato', f)", "window.addEventListener('blur', f)"]) certo(vaza(x) === 1, 'não viu o ouvinte que vaza', x);
    for (const x of ["this.scale.on('resize', f); this.events.once('shutdown', () => this.scale.off('resize', f))", "ligar(this, this.scale, 'resize', f)", "this.input.on('pointerdown', f)", "this.load.on('progress', f)", "this.input.keyboard.on('keydown-P', f)", "heroi.on('pointerup', f)"]) certo(vaza(x) === 0, 'acusou ouvinte que não vaza', x);

    const central = { ...no4, 'src/bus.js': "export const EventBus = new Phaser.Events.EventEmitter();" }, comBus = (corpo) => ver({ ...central, 'src/a.js': cena(corpo) }).length;
    certo(comBus("EventBus.on('fim', f, this)") === 1 && comBus("ligar(this, EventBus, 'fim', f)") === 0 && comBus("EventBus.on('fim', f); this.events.once('shutdown', () => EventBus.off('fim', f))") === 0, 'não viu o ouvinte no EventBus do projeto');

    const aviso = (textos) => ver({ ...no4, ...textos }).filter((l) => l.startsWith('AVISO')).join('|');
    const hud = "class Hud extends Phaser.Scene { constructor() { super('Hud'); } }";
    certo(/ninguém para a cena 'Hud'/.test(aviso({ 'src/a.js': cena("this.scene.launch('Hud')"), 'src/h.js': hud })), 'não viu o HUD que fica na tela');
    certo(!aviso({ 'src/a.js': cena("this.scene.launch('Hud'); this.events.once('shutdown', () => this.scene.stop('Hud'))"), 'src/h.js': hud }), 'acusou o HUD que alguém fecha');
    certo(/JustDown/.test(aviso({ 'src/a.js': 'Phaser.Input.Keyboard.JustDown(t)' })), 'não avisou do JustDown');
    certo(/disableBody/.test(aviso({ 'src/a.js': 'const g = this.physics.add.group(); g.killAndHide(t)' })) && !aviso({ 'src/a.js': 'const g = this.add.group(); g.killAndHide(t)' }), 'killAndHide em grupo de física');
    certo(/larguras diferentes/.test(aviso({ 'src/a.js': '({ pixelArt: true, scale: { mode: Phaser.Scale.FIT } })' })) && !aviso({ 'src/a.js': '({ pixelArt: true, scale: { mode: Phaser.Scale.FIT, snap: s } })' }), 'pixelArt com FIT e sem snap');
    certo(/arquivos chegaram/.test(aviso({ 'src/a.js': "this.load.image('a', 'a.png'); this.load.on('loaderror', f)" })) && !aviso({ 'src/a.js': "const f = faltantes(this.load); this.load.image('a', 'a.png')" }), 'carregamento sem conferência');

    const v = (textos) => { const x = versaoDoPhaser(projeto(`v${Math.random()}`, textos)); return x && `${x.versao} ${x.de.split(',')[0]}`; };
    certo(v({ ...no3, 'node_modules/phaser/package.json': '{"version":"4.2.1"}' }) === '4.2.1 node_modules', 'a versão instalada vale mais do que a pedida');
    certo(v(no3) === '3.90.0 package.json' && v({ 'index.html': '<script src="https://x/npm/phaser@3.80.1/dist/phaser.min.js">' }) === '3.80.1 index.html' && v({}) === null, 'versão pelo package.json e pelo HTML');
    const noModelo = conferir(modelo).problemas;
    certo(!noModelo.length, 'o modelo da skill tem problema', noModelo.map((p) => `${p.onde} ${p.texto}`).join(' | '));
  } finally { rmSync(pasta, { recursive: true, force: true }); }

  // ponte.mjs, com o EventEmitter do Node no lugar do que o Phaser usa
  const cenaFalsa = { events: new EventEmitter() }, emissor = new EventEmitter();
  let chamadas = 0;
  for (let i = 0; i < 10; i++) { ligar(cenaFalsa, emissor, 'pontos', () => { chamadas++; }); cenaFalsa.events.emit('shutdown'); }
  ligar(cenaFalsa, emissor, 'pontos', () => { chamadas++; });
  emissor.emit('pontos');
  certo(chamadas === 1, 'depois de 10 trocas de cena, um evento chama um ouvinte só', `chamou ${chamadas}`);
  certo(cenaFalsa.events.listenerCount('shutdown') === 1, 'o próprio ligar deixou ouvinte em shutdown');

  const load = new EventEmitter(), faltam = faltantes(load);
  for (const [k, t] of [['heroi', 'image'], ['heroi', 'audio'], ['fase', 'tilemapJSON']]) load.emit('addfile', k, t);
  load.emit('filecomplete', 'heroi', 'image'); load.emit('filecomplete', 'fase', 'tilemapJSON');
  certo([...faltam].join() === 'audio heroi', 'faltantes diz o tipo e a chave do que não chegou', [...faltam].join());

  const jogo = { events: new EventEmitter(), scale: new EventEmitter(), registry: { events: new EventEmitter() }, sound: Object.assign(new EventEmitter(), { sounds: [1, 2] }), anims: new EventEmitter(), textures: { getTextureKeys: () => ['a', 'b', 'c'] }, scene: { scenes: [{ sys: { settings: { key: 'Jogo' } }, events: new EventEmitter() }] } };
  jogo.scale.on('resize', () => {}); jogo.scale.on('resize', () => {}); jogo.scale.on('orientationchange', () => {}); jogo.scene.scenes[0].events.on('gol', () => {});
  const conta = contarSobras(jogo);
  certo(conta.scale === 3 && conta['cena Jogo'] === 1 && conta.imagens === 3 && conta.sons === 2 && conta.registry === 0, 'contarSobras soma os ouvintes de cada emissor', JSON.stringify(conta));

  // A partida, sem navegador, com o mesmo mapa que a cena desenha
  const mapa = JSON.parse(readFileSync(join(modelo, 'public', 'fase.json'), 'utf8')), fase = lerTiled(mapa);
  certo(fase.moedas.length === 6 && fase.solido.filter(Boolean).length === 95, 'o mapa do Tiled perdeu bloco ou objeto', `${fase.moedas.length} moedas, ${fase.solido.filter(Boolean).length} blocos`);
  const virado = structuredClone(mapa); virado.layers[0].data = virado.layers[0].data.map((g) => (g ? (g | 0x80000000) >>> 0 : 0));
  certo(lerTiled(virado).solido.filter(Boolean).length === 95, 'bloco virado no Tiled deixou de colidir');
  const andar = (e, entrada, segundos) => { const fatos = []; for (let i = 0; i < Math.round(segundos / DT); i++) fatos.push(...passo(e, entrada(e, i))); return fatos; };
  const chao = 10 * fase.bloco - AJUSTE.altura, e = novo(fase);
  andar(e, () => ({}), 0.5); certo(e.noChao && e.y === chao, 'o herói pousa no chão do mapa', `y ${e.y}`);
  andar(e, () => ({ dir: 1 }), 1); certo(Math.abs(e.x - fase.inicio.x - AJUSTE.velocidade) < 0.01, 'anda 90 px por segundo', `${e.x - fase.inicio.x}`);
  const pulo = andar(e, (_, i) => ({ pulo: i === 0 || i === 5 }), 1).filter((f) => f === 'pulo').length; certo(pulo === 1 && e.noChao, 'apertar no ar não pula de novo', `${pulo}`);
  andar(e, () => ({ dir: 1 }), 3); certo(e.vidas === 2, 'cair no buraco tira uma vida', `${e.vidas}`);
  // Pula quando o chão acaba 6 px à frente: vence a fase com as moedas do caminho de baixo.
  const some = (s) => (s.noChao && !s.fase.solido[10 * s.fase.largura + Math.floor((s.x + AJUSTE.largura + 6) / 16)]), f = novo(fase), fatos = andar(f, (s) => ({ dir: 1, pulo: some(s) }), 12);
  certo(f.fim === 'vitoria' && f.vidas === 3 && fatos.includes('moeda'), 'dá para vencer a fase', `${f.fim}, x ${f.x}, ${f.vidas} vidas`);

  if (falhas.length) { console.error(falhas.map((x) => `FALHOU: ${x}`).join('\n')); process.exitCode = 1; return; }
  console.log(`ok: ${SUMIU.length + MUDOU.length + NOVO.length} regras de versão, vazamento, avisos, ponte.mjs e a partida do modelo`);
}

if (process.argv[1]?.endsWith('conferir_phaser.mjs')) { // só quando este arquivo é o comando
  const [pasta, ...op] = process.argv.slice(2);
  if (pasta === '--teste') await testar();
  else if (!pasta || pasta.startsWith('-') || op.some((o) => o !== '--migrar') || !existsSync(pasta)) { console.log('Uso: node conferir_phaser.mjs <pasta do projeto> [--migrar]   |   --teste'); process.exitCode = pasta === '--help' ? 0 : 2; }
  else {
    const { versao, problemas } = conferir(pasta, { migrar: op.includes('--migrar') }), erros = problemas.filter((p) => p.nivel === 'ERRO').length;
    console.log(versao ? `Phaser ${versao.versao} (${versao.de})` : 'Não achei a versão do Phaser: conferindo como 4');
    for (const p of problemas) console.log(`${p.nivel.padEnd(5)} ${p.onde}  ${p.texto}`);
    console.log(`${erros} erro(s), ${problemas.length - erros} aviso(s)`);
    process.exitCode = erros ? 1 : 0;
  }
}
