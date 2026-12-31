#!/usr/bin/env node
// Lê um projeto de Phaser e aponta: código da versão errada, ouvinte que vaza na troca de cena e ajuste que falha em silêncio.
// Uso: node conferir_phaser.mjs <pasta do projeto> [--migrar]     node conferir_phaser.mjs --teste
//   --migrar  o código veio do Phaser 3 e vai para o 4: acusa também o que existe nos dois com sentido diferente.
// Sai com 1 se houver ERRO, e com 2 se não deu para conferir. AVISO não reprova. É leitura de texto: não roda o jogo e não acha tudo.
import { readdirSync, readFileSync, existsSync, statSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, relative, dirname, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

/** O que o Phaser 4 tirou. api: o caminho que existia no 3.90.0 e não existe no 4.3.0. */
export const SUMIU = [
  ...[['Bloom', 'Phaser.Actions.AddEffectBloom(alvo)'], ['Shine', 'Phaser.Actions.AddEffectShine(alvo)'], ['Circle', 'Phaser.Actions.AddMaskShape(obj, { useInternal: true }): sem useInternal, o círculo é do tamanho da tela'], ['Gradient', 'this.add.gradient(), que agora é um objeto'], ['Reveal', 'addWipe(largura, direcao, eixo, 1)']]
    .map(([nome, troca]) => ({ er: new RegExp(`\\.(?:preFX|postFX|internal|external)\\.add${nome}\\b`), api: `GameObjects.Components.FilterList.prototype.add${nome}`, troca })),
  { er: /\baddColorMatrix\(\s*\)\.(?!colorMatrix\b|set)\w+\s*\(/, api: 'Filters.ColorMatrix.prototype.sepia', troca: 'addColorMatrix().colorMatrix.sepia(): os prontos de cor mudaram para a propriedade colorMatrix' },
  { er: /\.(?:preFX|postFX)\b(?!\.add(?:Bloom|Shine|Circle|Gradient|Reveal)\b)/, api: 'GameObjects.Components.FX', troca: 'enableFilters() e depois filters.internal (era preFX) ou filters.external (era postFX); a câmera já tem filters' },
  { er: /\.(?:setPipeline|setPostPipeline|resetPipeline)\s*\(/, api: 'GameObjects.Sprite.prototype.setPipeline', troca: "setLighting(true) no lugar de 'Light2D'; filtro no lugar do resto" },
  { er: /\brenderer\.pipelines\b|\bPipelines?\.(?:\w+Pipeline)\b/, api: 'Renderer.WebGL.Pipelines', troca: 'render nodes, com render.renderNodes na configuração' },
  { er: /\b(?:createBitmapMask\s*\(|BitmapMask\b)/, api: 'Display.Masks.BitmapMask', troca: 'enableFilters() e depois filters.external.addMask(objetoDaMascara). A internal.addMask(chave) ignora a posição e estica a máscara no objeto inteiro' },
  { er: /\bGeom\.Point\b/, api: 'Geom.Point', troca: 'Phaser.Math.Vector2' },
  { er: /\bStructs\.Set\b/, api: 'Structs.Set', troca: 'o Set do JavaScript' },
  { er: /\bchildren\.(?:iterate|iterateLocal|contains|getArray)\s*\(|(?<!\b(?:this|scene|cena)\.)\bchildren\.each\s*\(/, api: 'Structs.Set', troca: 'group.getChildren(), que devolve uma lista, ou group.contains()' },
  { er: /\badd\.(?:mesh|plane)\s*\(/, api: 'GameObjects.Mesh', troca: 'this.add.mesh2d(), do 4.2 em diante' },
  { er: /\bload\.obj\s*\(/, api: 'Loader.FileTypes.OBJFile', troca: 'nada: o Phaser 4 não lê OBJ' },
  { er: /\btextures\.generate\s*\(/, api: 'Create', troca: 'graphics.generateTexture()' },
  { er: /\.(?:beginDraw|batchDraw|batchDrawFrame|drawFrame|endDraw)\s*\(/, api: 'Textures.DynamicTexture.prototype.beginDraw', troca: 'draw() ou stamp(), e render() no fim' },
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
  { er: /\baddGlow\s*\((?:[^,()]+,){3}/, cala: true, troca: 'addGlow(cor, fora, dentro, escala, knockout, qualidade, distancia): escala entrou antes de knockout, e qualidade passou de 0.1 para 10' },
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

/** Troca o conteúdo dos textos por espaços, sem mudar nada de lugar: sobra o que é código, para contar chaves. */
const semTextos = (t) => t.replace(/(['"])(?:\\.|(?!\1)[^\\\n])*\1|`(?:\\[^]|[^\\`])*`/g, (x) => x[0] + x.slice(1, -1).replace(/[^\n]/g, ' ') + x[0]);
/** O índice que fecha o parêntese, a chave ou o colchete aberto em i. */
function fecho(t, i) {
  for (let n = 0; i < t.length; i++) if ('([{'.includes(t[i])) n++; else if (')]}'.includes(t[i]) && --n === 0) return i;
  return t.length;
}
/** Os corpos { de, ate } de tudo que casa com a expressão, que termina na chave aberta. */
const corpos = (t, er) => [...t.matchAll(er)].map((m) => ({ de: m.index + m[0].length, ate: fecho(t, m.index + m[0].length - 1) }));
const CENA = /\bclass\b[^{]*\bextends\s+(?:Phaser\.)?Scene\b[^{]*\{/g;
const FASES = /\b(?:init|preload|create|update)\s*(?::\s*(?:async\s+)?(?:function\b\s*[\w$]*)?\s*)?\([^()]*\)\s*(?::\s*[\w$<>.]+\s*)?(?:=>\s*)?\{/g;

/** A versão instalada vale mais do que a pedida, e a pedida mais do que a do endereço no HTML. */
export function versaoDoPhaser(raiz) {
  const ler = (f) => (existsSync(join(raiz, f)) ? readFileSync(join(raiz, f), 'utf8').replace(/^\uFEFF/, '') : null); // o BOM que o Windows põe no começo derruba o JSON.parse
  const json = (f) => { try { return JSON.parse(ler(f) ?? 'null'); } catch (e) { throw new Error(`${f} não é um JSON válido: ${e.message}`); } };
  const instalado = json('node_modules/phaser/package.json'), pacote = json('package.json') ?? {};
  if (instalado) return { versao: instalado.version, de: 'node_modules' };
  const pedida = /\d+(?:\.\d+)*/.exec({ ...pacote.devDependencies, ...pacote.dependencies }.phaser ?? '')?.[0];
  if (pedida) return { versao: pedida, de: 'package.json, sem npm install' };
  for (const de of ['index.html', 'public/index.html']) {
    const cdn = /phaser(?:@|\/)v?(\d+(?:\.\d+)*)/.exec(ler(de) ?? '')?.[1];
    if (cdn) return { versao: cdn, de };
  }
  return null;
}

const FORA = /^(?:node_modules|dist.*|build|coverage|android|ios|\..+)$/;
function* arquivos(dir) {
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, f.name);
    if (f.isDirectory()) { if (!FORA.test(f.name)) yield* arquivos(abs); }
    else if (/^\.(?:[cm]?[jt]s|[jt]sx|html)$/.test(extname(f.name)) && !/\.min\.js$|\.d\.ts$/.test(f.name)) {
      const s = statSync(abs, { throwIfNoEntry: false }); // sem resposta, é um atalho quebrado
      if (s?.isFile() && s.size < 1e6) yield abs;
    }
  }
}

/** Emissores que vivem mais do que a cena. this.input, this.load, this.time, this.tweens, this.physics.world e as câmeras se limpam sozinhos. this.data.events é o próprio this.events. */
const VIVE_MAIS = /^(?:this\.(?:sys\.)?(?:events|data\.events|scale|sound|textures|anims)|this\.scene\.events|this\.(?:sys\.)?(?:game\.)?(?:registry\.events|scale|events|sound)|this\.input\.manager\.events|(?!this\.)[\w$]+\.events|this\.scene\.get\([^()]*\)\.events)$/;
const DA_CENA = /^(?:this\.)?(?:scene|cena)\.(?:sys\.)?events$/; // o inimigo que escuta a cena, quase sempre em um arquivo só dele

export function conferir(raiz, { migrar = false } = {}) {
  const achado = versaoDoPhaser(raiz), quatro = migrar || Number.parseInt(achado?.versao ?? '4') >= 4, problemas = [];
  const textos = [...arquivos(raiz)].map((abs) => ({ nome: relative(raiz, abs).replaceAll('\\', '/'), t: semComentarios(readFileSync(abs, 'utf8')) }));
  const tudo = textos.map((x) => x.t).join('\n');
  const proprios = new Set([...tudo.matchAll(/^(?:export\s+)?(?:const|let|var)\s+([\w$]+)[^=\n]{0,80}=\s*new\s+(?:[\w$]+\.){0,3}EventEmitter\b/gm)].map((m) => m[1])); // o EventBus do projeto, criado fora das cenas
  const acusar = (nivel, { nome, t }, i, texto) => problemas.push({ nivel, onde: `${nome}:${t.slice(0, i).split('\n').length}`, texto });
  const cadaVez = (t, er) => t.matchAll(new RegExp(er.source, `${er.flags.replace('g', '')}g`));

  for (const a of textos) {
    const codigo = semTextos(a.t), daCena = [...corpos(codigo, CENA), ...corpos(codigo, FASES)], dentro = (lista, i) => lista.some(({ de, ate }) => i >= de && i < ate);
    for (const r of quatro ? [...SUMIU, ...(migrar ? MUDOU : [])] : NOVO)
      for (const m of cadaVez(a.t, r.er)) acusar('ERRO', a, m.index, `${m[0].trim().replace(/\s*\($/, '()')} ${quatro ? (MUDOU.includes(r) ? 'mudou no Phaser 4' : r.cala ? 'falha em silêncio no Phaser 4' : 'não funciona no Phaser 4') : 'só existe no Phaser 4'}. Use ${r.troca}`);
    if (quatro && /\.renderTexture\s*\(|\baddDynamicTexture\s*\(/.test(a.t) && /\.(?:draw|stamp|repeat|erase)\s*\(/.test(a.t) && !/\.render\s*\(|\.setRenderMode\s*\(/.test(a.t))
      acusar('ERRO', a, a.t.search(/\.renderTexture\s*\(|\baddDynamicTexture\s*\(/), 'textura desenhada sem render(): no Phaser 4 ela fica vazia, sem aviso');

    // Fora da cena, o código roda uma vez só. O que começa por this. é da cena, esteja em que função estiver.
    const juntos = a.t.replace(/\(\s+/g, '(');
    for (const m of a.t.matchAll(/\.on\(\s*([^,()]+),/g)) {
      const emissor = /(?:[\w$]+\.)*[\w$]+(?:\([^()]*\))?(?:\.[\w$]+)*$/.exec(a.t.slice(Math.max(0, m.index - 90), m.index))?.[0] ?? '', evento = m[1].trim(), curto = emissor.replace(/^this\.(?=scene|cena)/, '');
      const vaza = DA_CENA.test(emissor) || (daCena.length && (dentro(daCena, m.index) || emissor.startsWith('this.')) && (VIVE_MAIS.test(emissor) || proprios.has(emissor)));
      if (vaza && ![`off(${evento}`, `removeListener(${evento}`, 'removeAllListeners('].some((x) => juntos.includes(`${curto}.${x}`)))
        acusar('ERRO', a, m.index, `${emissor}.on(${evento}) não é desligado: a cena que reinicia soma mais um ouvinte. Use ${DA_CENA.test(emissor) ? "off() no 'destroy' do objeto que escuta" : "ligar(), de ponte.mjs, ou off() no 'shutdown'"}`);
    }
    for (const m of a.t.matchAll(/\b(window|document|globalThis)\.addEventListener\(\s*([^,]+),/g)) {
      const chamada = a.t.slice(m.index, fecho(codigo, codigo.indexOf('(', m.index)));
      if (dentro(daCena, m.index) && !/\bonce\s*:\s*true|\bsignal\b/.test(chamada) && !a.t.includes(`${m[1]}.removeEventListener(${m[2]}`)) acusar('ERRO', a, m.index, `${m[1]}.addEventListener(${m[2].trim()}) não é desligado no 'shutdown'`);
    }
    if (daCena.length || /\bthis\.(?:scene|cena)\b|\bclass\b[^{]*\bextends\s+Phaser\.|\bconstructor\s*\([^)]*\b(?:scene|cena)\b/.test(codigo)) for (const m of codigo.matchAll(/(?<![\w$.])(?:window\.)?set(Interval|Timeout)\s*\(/g))
      if (dentro([...daCena, ...corpos(codigo, /\bclass\b[^{]*\{/g)], m.index) && !codigo.includes(`clear${m[1]}(`)) acusar('AVISO', a, m.index, `set${m[1]} não para na pausa nem na troca de cena: o da partida anterior segue rodando. Use ${m[1] === 'Interval' ? 'this.time.addEvent({ delay, loop: true, callback })' : 'this.time.delayedCall(ms, f)'}`);
    // Lista que nasce com o objeto da cena, no campo da classe ou no constructor, e que ninguém esvazia.
    for (const { de, ate } of corpos(codigo, CENA)) {
      const corpo = codigo.slice(de, ate), funcoes = corpos(corpo, /\{/g), nasce = corpos(corpo, /\bconstructor\s*\([^()]*\)\s*\{/g)[0] ?? { de: 0, ate: 0 }, resto = corpo.slice(0, nasce.de) + corpo.slice(nasce.ate);
      for (const m of corpo.matchAll(/(?<=^|[;{}\n])(\s*)(this\.|(?:(?:private|public|protected|readonly)\s+)*)([\w$]+)\s*(?::[^=;{}()\n]+)?=\s*(?:\[|new\s+(?:Map|Set)\b)/g)) {
        const nome = m[3].replaceAll('$', '\\$&'), noLugar = m[2] === 'this.' ? dentro([nasce], m.index) : !dentro(funcoes, m.index);
        if (noLugar && new RegExp(`this\\.${nome}\\.(?:push|unshift|add|set)\\(`).test(corpo) && !new RegExp(`this\\.${nome}(?:(?:\\.length)?\\s*=(?!=)|\\.clear\\()`).test(resto))
          acusar('AVISO', a, de + m.index + m[1].length, `a lista ${m[3]} nasce uma vez só: o restart não a esvazia, e ela guarda o que é da partida anterior. Crie no create()`);
      }
    }
    for (const m of a.t.matchAll(/\.launch\(\s*(['"`])([^'"`]+)\1/g)) {
      const dela = textos.find((x) => new RegExp(`(?:super\\(\\s*|key:\\s*)['"\`]${m[2].replace(/[^\w-]/g, '.')}['"\`]`).test(x.t));
      if (!new RegExp(`\\.stop\\(\\s*['"\`]${m[2].replace(/[^\w-]/g, '.')}['"\`]`).test(tudo) && !/\bscene\.stop\(\s*\)/.test(dela?.t ?? '')) acusar('AVISO', a, m.index, `ninguém para a cena '${m[2]}': start e restart param só a cena que os chama, e ela continua na tela`);
    }
    const just = a.t.search(/\bJustDown\s*\(/);
    if (just >= 0) acusar('AVISO', a, just, "JustDown perde o toque que começa e acaba entre dois quadros. Use tecla.on('down') e gaste o aperto no passo");
    if (/\bphysics\.add\.(?:group|staticGroup)\s*\(/.test(a.t)) for (const m of a.t.matchAll(/\.killAndHide\s*\(/g)) acusar('AVISO', a, m.index, 'killAndHide esconde e deixa o corpo de física ligado. Use disableBody(true, true)');
    const fit = a.t.search(/\bScale\.(?:FIT|EXPAND)\b/);
    if (fit >= 0 && /\bpixelArt\s*:\s*true/.test(a.t) && !/\bdevicePixelRatio\b/.test(a.t)) acusar('AVISO', a, fit, 'pixelArt com FIT: os pixels saem com larguras diferentes, ou, com snap do tamanho do jogo, ele fica pequeno no celular. Use Scale.NONE com zoomInteiro(), de ponte.mjs');
    for (const m of a.t.matchAll(/\bload\.audio\(/g)) {
      const chamada = a.t.slice(m.index, fecho(codigo, m.index + m[0].length - 1));
      if (/\.(?:ogg|opus)\b/i.test(chamada) && !/\.(?:mp3|m4a|aac|mp4|wav)\b/i.test(chamada)) acusar('AVISO', a, m.index, "som só em .ogg: o iPhone antes do iOS 18.4 não toca, o arquivo nem entra na fila, e o play lança um erro. Passe uma lista: ['x.ogg', 'x.m4a']");
    }
  }
  if (/\bthis\.load\.\w+\s*\(/.test(tudo) && !/['"`](?:filecomplete|addfile)\b|\bfaltantes\s*\(/.test(tudo)) problemas.push({ nivel: 'AVISO', onde: 'projeto', texto: 'nada confere se os arquivos chegaram. loaderror não cobre o servidor que devolve uma página com 200; use faltantes(), de ponte.mjs' });
  return { versao: achado, lidos: textos.length, problemas };
}

async function testar() {
  const falhas = [], certo = (ok, caso, detalhe = '') => { if (!ok) falhas.push(`${caso}${detalhe && `: ${detalhe}`}`); };
  const modelo = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'modelo');
  const { ligar, faltantes, contarSobras, zoomInteiro } = await import('../assets/modelo/src/ponte.mjs');
  const { AJUSTE, DT, lerTiled, novo, passo } = await import('../assets/modelo/src/sim/partida.mjs');

  // O conferidor
  const pasta = mkdtempSync(join(tmpdir(), 'forja-phaser-'));
  const projeto = (nome, textos) => { const d = join(pasta, nome); for (const [f, t] of Object.entries(textos)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); } return d; };
  const no4 = { 'package.json': '{"dependencies":{"phaser":"^4.3.0"}}' }, no3 = { 'package.json': '{"dependencies":{"phaser":"~3.90.0"}}' };
  const ver = (textos, op) => conferir(projeto(`p${Math.random()}`, textos), op).problemas.map((p) => `${p.nivel} ${p.onde} ${p.texto}`);
  const cena = (corpo) => `import Phaser from 'phaser';\nexport class A extends Phaser.Scene { create() {\n${corpo}\n} }`;
  try {
    const antigos = ['s.preFX.addGlow()', 'cam.postFX.addBloom()', 's.filters.internal.addShine()', 's.preFX.addCircle()', 'cam.filters.external.addGradient()', 's.postFX.addReveal()', 'f.addColorMatrix().sepia()', "s.setPipeline('Light2D')", 'renderer.pipelines.get("x")', 's.createBitmapMask()', 'new Phaser.Geom.Point(1, 2)', 'new Phaser.Structs.Set()', 'g.children.iterate(f)', 'this.inimigos.children.each(f)', 'this.add.mesh(0, 0)', "this.load.obj('a')", "this.textures.generate('a', {})", 'rt.beginDraw()', "rt.drawFrame('x', 0)", 'grade.setOutlineStyle(1)', "import('phaser/dist/phaser.js')", 's.setTintFill(1)', 'g.children.entries.length', 'Phaser.Math.PI2', 's.tintFill = true', 's.setMask(m)'];
    certo(antigos.length >= SUMIU.length, 'toda regra tem um exemplo');
    for (const x of antigos) { const r = ver({ ...no4, 'src/a.js': `// x\nconst a = () => ${x};` }).filter((l) => l.startsWith('ERRO')); certo(r.length === 1 && r[0].includes('src/a.js:2 '), 'não acusou o que o Phaser 4 tirou', `${x} deu ${JSON.stringify(r)}`); }
    for (const r of SUMIU) certo(antigos.some((x) => r.er.test(x)), 'regra sem exemplo', r.er.source);
    certo(!ver({ ...no3, 'src/a.js': antigos.filter((x) => !x.includes('filters.')).join(';\n') }).some((l) => l.includes('Phaser 4')), 'reclamou de código do Phaser 3 em projeto do 3');
    certo(ver({ ...no3, 'src/a.js': 's.enableFilters(); s.setLighting(true)' }).length === 2, 'não acusou código do 4 em projeto do 3');
    certo(ver({ ...no3, 'src/a.js': 's.setTintFill(1)' }, { migrar: true }).length === 1, '--migrar não olhou o projeto do 3 como se fosse para o 4');
    const mudaram = ['Phaser.Math.TAU', "this.add.shader('x', 0, 0)", 's.filters.internal.addGlow(0xffffff, 4, 0, true)'];
    for (const x of mudaram) certo(!ver({ ...no4, 'src/a.js': x }).length && ver({ ...no4, 'src/a.js': x }, { migrar: true }).length === 1, 'o que mudou de sentido só é erro para quem vem do 3', x);
    for (const r of MUDOU) certo(mudaram.some((x) => r.er.test(x)), 'regra sem exemplo', r.er.source);
    certo(!ver({ ...no4, 'src/a.js': 's.enableFilters(); s.filters.internal.addWipe(0.1, 0, 0, 1); s.filters.internal.addColorMatrix().colorMatrix.sepia(); this.children.each(f)' }).length, 'reclamou da própria troca que sugere');
    certo(!ver({ ...no4, 'src/a.js': '// s.preFX\n/* s.setTintFill(1) */ const u = "http://x"; for (const x of g.children.entries()) f(x);' }).length, 'reclamou de comentário ou de entries()');
    certo(!ver({ ...no4, 'node_modules/x/a.js': 's.preFX', 'dist/a.js': 's.preFX' }).length, 'leu node_modules ou dist');
    certo(ver({ ...no4, 'src/a.js': "const rt = this.add.renderTexture(0, 0); rt.draw('x')" }).length === 1 && !ver({ ...no4, 'src/a.js': "const rt = this.add.renderTexture(0, 0); rt.draw('x').render()" }).length && !ver({ ...no4, 'src/a.js': "const rt = this.add.renderTexture(0, 0).setRenderMode('all'); rt.draw('x')" }).length, 'textura desenhada sem render()');

    const vaza = (corpo) => ver({ ...no4, 'src/a.js': cena(corpo) }).filter((l) => l.includes('não é desligado')).length;
    for (const x of ["this.data.events.on('changedata', f)", "this.scale.on('resize', this.f)", "this.registry.events.on('changedata', f, this)", "this.game.events.on('hidden', f)", "this.events.on('gol', f)", "jogo.events.on('fato', f)", "this.scene.get('Jogo').events.on('fato', f)", "window.addEventListener('blur', f)"]) certo(vaza(x) === 1, 'não viu o ouvinte que vaza', x);
    for (const x of ["this.scale.on('resize', f); this.events.once('shutdown', () => this.scale.off('resize', f))", "ligar(this, this.scale, 'resize', f)", "this.input.on('pointerdown', f)", "this.load.on('progress', f)", "this.input.keyboard.on('keydown-P', f)", "heroi.on('pointerup', f)", "window.addEventListener('pointerdown', this.tocar, { once: true })", "window.addEventListener('blur', f, { signal: s })"]) certo(vaza(x) === 0, 'acusou ouvinte que não vaza', x);
    const umArquivo = `${cena("const t = '{'; this.add.text(0, 0, 'oi')")}\nconst game = new Phaser.Game({ scene: A });`;
    certo(!ver({ ...no4, 'src/a.js': `${umArquivo}\nwindow.addEventListener('resize', f);\ngame.events.on('ready', f);` }).length, 'acusou ouvinte ligado uma vez só, fora da cena');
    certo(ver({ ...no4, 'src/a.js': `${umArquivo}\nfunction ligarTudo() { this.scale.on('resize', f); }` }).length === 1, 'não viu o ouvinte que vaza em função chamada pela cena');
    const inimigo = (corpo) => ver({ ...no4, 'src/a.js': cena(''), 'src/inimigo.js': `export class Inimigo extends Phaser.GameObjects.Sprite { constructor(scene) { super(scene); ${corpo} } }` }).join('|');
    certo(/'destroy' do objeto que escuta/.test(inimigo("scene.events.on('update', this.anda, this)")) && /src\/inimigo/.test(inimigo("this.scene.events.on('update', this.anda, this)")), 'não viu o inimigo que escuta a cena e nunca desliga');
    certo(!inimigo("scene.events.on('update', this.anda, this); this.once('destroy', () => scene.events.off('update', this.anda, this))") && !inimigo("this.anims.on('animationcomplete', f)"), 'acusou o inimigo que desliga');

    const central = { ...no4, 'src/bus.js': "export const EventBus = new Phaser.Events.EventEmitter();" }, comBus = (corpo) => ver({ ...central, 'src/a.js': cena(corpo) }).length;
    certo(comBus("EventBus.on('fim', f, this)") === 1 && comBus("ligar(this, EventBus, 'fim', f)") === 0 && comBus("EventBus.on('fim', f); this.events.once('shutdown', () => EventBus.off('fim', f))") === 0, 'não viu o ouvinte no EventBus do projeto');

    const aviso = (textos) => ver({ ...no4, ...textos }).filter((l) => l.startsWith('AVISO')).join('|');
    const hud = "class Hud extends Phaser.Scene { constructor() { super('Hud'); } }";
    certo(/ninguém para a cena 'Hud'/.test(aviso({ 'src/a.js': cena("this.scene.launch('Hud')"), 'src/h.js': hud })), 'não viu o HUD que fica na tela');
    certo(!aviso({ 'src/a.js': cena("this.scene.launch('Hud'); this.events.once('shutdown', () => this.scene.stop('Hud'))"), 'src/h.js': hud }), 'acusou o HUD que alguém fecha');
    certo(/setInterval.*addEvent/.test(aviso({ 'src/a.js': cena('setInterval(() => this.nascer(), 1000)') })) && /setTimeout.*delayedCall/.test(inimigo('setTimeout(() => this.destroy(), 500)')) && !aviso({ 'src/a.js': cena('this.t = setTimeout(f, 9); this.events.once("shutdown", () => clearTimeout(this.t))'), 'src/rede.js': 'setInterval(ping, 1000)' }), 'relógio do navegador dentro do jogo');
    const lista = (campo, noConstrutor, noCreate) => /nasce uma vez só/.test(aviso({ 'src/a.ts': `class A extends Phaser.Scene {\n  ${campo}\n  constructor() { super('A'); ${noConstrutor} }\n  create() { ${noCreate} this.inimigos.push(1); }\n}` }));
    certo(lista('private inimigos: Inimigo[] = [];', '', '') && lista('', 'this.inimigos = [];', '') && !lista('inimigos = [];', '', 'this.inimigos = [];') && !lista('', '', 'const outra = []; this.inimigos = [];'), 'lista que atravessa o restart');
    certo(/iOS/.test(aviso({ 'src/a.js': "faltantes(this.load); this.load.audio('x', 'x.ogg')" })) && !aviso({ 'src/a.js': "faltantes(this.load); this.load.audio('x', ['x.ogg', 'x.m4a'])" }), 'som só em .ogg');
    certo(/JustDown/.test(aviso({ 'src/a.js': 'Phaser.Input.Keyboard.JustDown(t)' })), 'não avisou do JustDown');
    certo(/disableBody/.test(aviso({ 'src/a.js': 'const g = this.physics.add.group(); g.killAndHide(t)' })) && !aviso({ 'src/a.js': 'const g = this.add.group(); g.killAndHide(t)' }), 'killAndHide em grupo de física');
    certo(/larguras diferentes/.test(aviso({ 'src/a.js': '({ pixelArt: true, scale: { mode: Phaser.Scale.FIT } })' })) && /pequeno no celular/.test(aviso({ 'src/a.js': '({ pixelArt: true, scale: { mode: Phaser.Scale.FIT, snap: s } })' })) && !aviso({ 'src/a.js': '({ pixelArt: true, scale: { mode: Phaser.Scale.NONE, zoom: zoomInteiro(caixa, 320, 180, devicePixelRatio) } })' }), 'pixelArt com FIT');
    certo(/arquivos chegaram/.test(aviso({ 'src/a.js': "this.load.image('a', 'a.png'); this.load.on('loaderror', f)" })) && !aviso({ 'src/a.js': "const f = faltantes(this.load); this.load.image('a', 'a.png')" }), 'carregamento sem conferência');

    const v = (textos) => { try { const x = versaoDoPhaser(projeto(`v${Math.random()}`, textos)); return x && `${x.versao} ${x.de.split(',')[0]}`; } catch (e) { return e.message; } };
    certo(v({ ...no3, 'node_modules/phaser/package.json': '{"version":"4.2.1"}' }) === '4.2.1 node_modules', 'a versão instalada vale mais do que a pedida');
    certo(v(no3) === '3.90.0 package.json' && v({ 'index.html': '<script src="https://x/npm/phaser@3.80.1/dist/phaser.min.js">' }) === '3.80.1 index.html' && v({ 'public/index.html': 'phaser@4.3.0' }) === '4.3.0 public/index.html' && v({}) === null, 'versão pelo package.json e pelo HTML');
    certo(v({ 'package.json': `\uFEFF${no3['package.json']}` }) === '3.90.0 package.json', 'package.json com BOM');
    certo(v({ 'package.json': '{"a": 1,}' }).startsWith('package.json não é um JSON válido'), 'package.json quebrado vira uma frase');
    const solto = projeto('solto', { 'public/index.html': 'phaser@4.3.0', 'public/js/jogo.js': 's.preFX.addGlow()', 'public/js/lib.min.js': 's.preFX.addGlow()' }); try { symlinkSync(join(solto, 'sumiu.js'), join(solto, 'atalho.js')); } catch { /* o Windows sem modo de desenvolvedor não cria atalho */ }
    const lido = conferir(solto); certo(lido.lidos === 2 && lido.problemas.length === 1, 'jogo sem bundler, com o código em public/ e um atalho quebrado', JSON.stringify(lido));
    const comando = (alvo) => { const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), alvo], { encoding: 'utf8' }); return `${r.status} ${r.stdout}${r.stderr}`; };
    mkdirSync(join(pasta, 'vazia'));
    certo(/^2 .*nada para conferir/s.test(comando(join(pasta, 'vazia'))) && /^2 .*pasta do projeto/s.test(comando(join(solto, 'public/js/jogo.js'))) && /^1 .*2 arquivo/s.test(comando(solto)), 'pasta vazia ou arquivo solto não pode sair com 0');
    const noModelo = conferir(modelo).problemas;
    certo(!noModelo.length, 'o modelo da skill tem problema', noModelo.map((p) => `${p.onde} ${p.texto}`).join(' | '));
  } finally { rmSync(pasta, { recursive: true, force: true }); }

  // ponte.mjs, com um emissor que guarda o contexto do ouvinte, como o do Phaser. O do Node não guarda.
  class Emissor {
    tem = [];
    on(ev, f, ctx = this, uma = false) { this.tem.push({ ev, f, ctx, uma }); return this; }
    once(ev, f, ctx) { return this.on(ev, f, ctx, true); }
    off(ev, f, ctx) { this.tem = this.tem.filter((o) => o.ev !== ev || (f && (o.f !== f || (ctx && o.ctx !== ctx)))); return this; }
    removeAllListeners(ev) { return this.off(ev); }
    emit(ev, ...a) { for (const o of this.tem.filter((o) => o.ev === ev)) { if (o.uma) this.tem = this.tem.filter((x) => x !== o); o.f.apply(o.ctx, a); } }
    eventNames() { return [...new Set(this.tem.map((o) => o.ev))]; }
    listenerCount(ev) { return this.tem.filter((o) => o.ev === ev).length; }
  }
  const cenaFalsa = { events: new Emissor(), chamadas: 0 }, outraCena = { events: new Emissor(), chamadas: 0 }, emissor = new Emissor(), somar = function () { this.chamadas++; };
  ligar(outraCena, emissor, 'pontos', somar);
  for (let i = 0; i < 10; i++) { ligar(cenaFalsa, emissor, 'pontos', somar); cenaFalsa.events.emit('shutdown'); }
  ligar(cenaFalsa, emissor, 'pontos', somar);
  emissor.emit('pontos');
  certo(cenaFalsa.chamadas === 1, 'depois de 10 trocas de cena, um evento chama um ouvinte só, com o this da cena', `chamou ${cenaFalsa.chamadas}`);
  certo(outraCena.chamadas === 1, 'desligar o ouvinte de uma cena não desliga o da outra', `chamou ${outraCena.chamadas}`);
  certo(cenaFalsa.events.listenerCount('shutdown') === 1, 'o próprio ligar deixou ouvinte em shutdown');

  const escala = (largura, altura, densidade) => zoomInteiro({ width: largura, height: altura }, 320, 180, densidade) * densidade;
  const escalas = [[750, 340, 3, 5], [844, 390, 3, 6], [1280, 595, 1.5, 4], [915, 412, 2.625, 6], [1536, 730, 1.25, 5], [800, 450, 1, 2], [Math.floor(1920 * 64 / 1.1) / 64, Math.floor(1080 * 64 / 1.1) / 64, 1.1, 6], [200, 100, 1, 1]];
  // No de 1,1, a tela inteira a 110%: o navegador mede em 1/64 de pixel, para baixo, e sem a folga a conta dá 5.
  for (const [l, a, d, vezes] of escalas) certo(Math.abs(escala(l, a, d) - vezes) < 1e-9, 'cada pixel do jogo ocupa um número inteiro de pixels do aparelho, o maior que cabe', `${l}x${a} com densidade ${d.toFixed(3)} deu ${escala(l, a, d)}, e não ${vezes}`);

  const load = new Emissor(), faltam = faltantes(load);
  for (const [k, t] of [['heroi', 'image'], ['heroi', 'audio'], ['fase', 'tilemapJSON']]) load.emit('addfile', k, t);
  load.emit('filecomplete', 'heroi', 'image'); load.emit('filecomplete', 'fase', 'tilemapJSON');
  certo([...faltam].join() === 'audio heroi', 'faltantes diz o tipo e a chave do que não chegou', [...faltam].join());

  const jogo = { events: new Emissor(), scale: new Emissor(), registry: { events: new Emissor() }, sound: Object.assign(new Emissor(), { sounds: [1, 2] }), anims: new Emissor(), textures: Object.assign(new Emissor(), { getTextureKeys: () => ['a', 'b', 'c'] }), scene: { scenes: [{ sys: { settings: { key: 'Jogo' } }, events: new Emissor() }] } };
  jogo.scale.on('resize', () => {}); jogo.scale.on('resize', () => {}); jogo.scale.on('orientationchange', () => {}); jogo.scene.scenes[0].events.on('gol', () => {}); jogo.textures.on('addtexture', () => {});
  const conta = contarSobras(jogo);
  certo(conta.scale === 3 && conta['cena Jogo'] === 1 && conta.imagens === 3 && conta.sons === 2 && conta.textures === 1 && conta.registry === 0, 'contarSobras soma os ouvintes de cada emissor', JSON.stringify(conta));

  // A partida, sem navegador, com o mesmo mapa que a cena desenha
  const mapa = JSON.parse(readFileSync(join(modelo, 'public', 'fase.json'), 'utf8')), fase = lerTiled(mapa);
  certo(fase.moedas.length === 6 && fase.solido.filter(Boolean).length === 95, 'o mapa do Tiled perdeu bloco ou objeto', `${fase.moedas.length} moedas, ${fase.solido.filter(Boolean).length} blocos`);
  const virado = structuredClone(mapa); virado.layers[0].data = virado.layers[0].data.map((g) => (g ? (g | 0x80000000) >>> 0 : 0));
  certo(lerTiled(virado).solido.filter(Boolean).length === 95, 'bloco virado no Tiled deixou de colidir');
  for (const [troca, como] of [[{ encoding: 'base64', data: 'AQAAAA==' }, 'em base64'], [{ data: undefined, chunks: [] }, 'infinito']]) {
    const outro = structuredClone(mapa); Object.assign(outro.layers[0], troca); let recado = ''; try { lerTiled(outro); } catch (e) { recado = e.message; }
    certo(/Layer Data Format = CSV/.test(recado), `mapa ${como} explica o que mudar no Tiled`, recado);
  }
  const andar = (e, entrada, segundos) => { const fatos = []; for (let i = 0; i < Math.round(segundos / DT); i++) fatos.push(...passo(e, entrada(e, i))); return fatos; };
  const chao = 10 * fase.bloco - AJUSTE.altura, e = novo(fase);
  andar(e, () => ({}), 0.5); certo(e.noChao && e.y === chao, 'o herói pousa no chão do mapa', `y ${e.y}`);
  andar(e, () => ({ dir: 1 }), 1); certo(Math.abs(e.x - fase.inicio.x - AJUSTE.velocidade) < 0.01, 'anda 90 px por segundo', `${e.x - fase.inicio.x}`);
  const pulo = andar(e, (_, i) => ({ pulo: i === 0 || i === 5 }), 1).filter((f) => f === 'pulo').length; certo(pulo === 1 && e.noChao, 'apertar no ar não pula de novo', `${pulo}`);
  andar(e, () => ({ dir: 1 }), 3); certo(e.vidas === 2, 'cair no buraco tira uma vida', `${e.vidas}`);
  // A regra em salas desenhadas à mão, de 16 px por bloco.
  const sala = (...linhas) => novo({ largura: linhas[0].length, altura: linhas.length, bloco: 16, solido: [...linhas.join('')].map((c) => c === '#'), inicio: { x: 20, y: 16 * linhas.length - 16 - AJUSTE.altura }, moedas: [], fim: { x: 1e6, y: 1e6 } });
  const parede = sala('.....', '...#.', '#####'); andar(parede, () => ({ dir: 1 }), 1); certo(parede.x === 48 - AJUSTE.largura && parede.y === 32 - AJUSTE.altura, 'a parede segura o herói', `x ${parede.x}`);
  const borda = sala('....', '....', '####'); andar(borda, () => ({ dir: -1 }), 1); certo(borda.x === 0, 'a borda do mapa segura o herói', `x ${borda.x}`);
  andar(borda, () => ({ dir: 1 }), 0.1); const x0 = borda.x, y0 = borda.y; passo(borda, { dir: 1, pulo: true }); certo(borda.antesX === x0 && borda.antesY === y0 && borda.x > x0 && borda.y < y0, 'antesX e antesY guardam o passo anterior, que a cena usa para interpolar');
  const teto = sala('#####', '.....', '.....', '#####'); andar(teto, () => ({}), 0.1); passo(teto, { pulo: true }); let subiu = 0; while (teto.vy < 0 && subiu < 60) { passo(teto); subiu++; } certo(subiu < 8 && teto.vy === 0, 'bater a cabeça no teto acaba com a subida', `${subiu} passos, vy ${teto.vy}`);
  const cedo = sala('.....', '.....', '.....', '#####'); andar(cedo, () => ({}), 0.1); passo(cedo, { pulo: true }); while (cedo.y < 48 - AJUSTE.altura - 20 || cedo.vy < 0) passo(cedo); certo(passo(cedo, { pulo: true }).length === 0 && andar(cedo, () => ({}), 0.12).includes('pulo'), 'pulo apertado pouco antes de pousar ainda sai');
  const buraco = sala('.....', '.....'), quedas = andar(buraco, () => ({}), 10); certo(quedas.filter((x) => x === 'queda').length === 3 && buraco.fim === 'derrota' && buraco.vidas === 0, 'a terceira queda acaba o jogo', `${quedas.length} quedas, ${buraco.vidas} vidas`);
  // Pula quando o chão acaba 6 px à frente: vence a fase com as moedas do caminho de baixo.
  const some = (s) => (s.noChao && !s.fase.solido[10 * s.fase.largura + Math.floor((s.x + AJUSTE.largura + 6) / 16)]), f = novo(fase), fatos = andar(f, (s) => ({ dir: 1, pulo: some(s) }), 12);
  certo(f.fim === 'vitoria' && f.vidas === 3 && fatos.includes('moeda'), 'dá para vencer a fase', `${f.fim}, x ${f.x}, ${f.vidas} vidas`);

  if (falhas.length) { console.error(falhas.map((x) => `FALHOU: ${x}`).join('\n')); process.exitCode = 1; return; }
  console.log(`ok: ${SUMIU.length + MUDOU.length + NOVO.length} regras de versão, vazamento, avisos, ponte.mjs e a partida do modelo`);
}

if (process.argv[1]?.endsWith('conferir_phaser.mjs')) { // só quando este arquivo é o comando
  const [pasta, ...op] = process.argv.slice(2), sair = (codigo, texto) => { console.log(texto); process.exitCode = codigo; };
  if (pasta === '--teste') await testar();
  else if (!pasta || pasta.startsWith('-') || op.some((o) => o !== '--migrar')) sair(pasta === '--help' ? 0 : 2, 'Uso: node conferir_phaser.mjs <pasta do projeto> [--migrar]   |   --teste');
  else if (!statSync(pasta, { throwIfNoEntry: false })?.isDirectory()) sair(2, `${pasta} não é uma pasta. Passe a pasta do projeto, onde fica o package.json ou o index.html`);
  else try {
    const { versao, lidos, problemas } = conferir(pasta, { migrar: op.includes('--migrar') }), erros = problemas.filter((p) => p.nivel === 'ERRO').length;
    console.log(versao ? `Phaser ${versao.versao} (${versao.de})` : 'Não achei a versão do Phaser: conferindo como 4');
    for (const p of problemas) console.log(`${p.nivel.padEnd(5)} ${p.onde}  ${p.texto}`);
    if (lidos) sair(erros ? 1 : 0, `${lidos} arquivo(s), ${erros} erro(s), ${problemas.length - erros} aviso(s)`);
    else sair(2, `Não há nada para conferir em ${pasta}: nenhum .js, .ts ou .html fora de node_modules, dist e build`);
  } catch (e) { sair(2, `Não deu para conferir: ${e.message}`); }
}
