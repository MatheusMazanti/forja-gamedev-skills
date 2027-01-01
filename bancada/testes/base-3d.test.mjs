// Constrói com o Vite e joga no Chromium, com teclado e dois dedos de verdade, o ponto de partida 3D de threejs-workflow (assets/base-3d),
// e mede no three.js instalado o que o texto da skill diz sobre o EffectComposer. Precisa de npm install na bancada e do Chromium do Playwright.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { BANCADA, listarSkills, rodar, emParalelo, linhasSemRodar, origensPublicadas, pastaTemporaria, apagarPasta } from '../comum.mjs';

const pasta = (nome) => listarSkills().find((s) => s.nome === nome).dir, MODELO = join(pasta('threejs-workflow'), 'assets', 'base-3d');
const VITE = join(BANCADA, 'node_modules', 'vite', 'bin', 'vite.js');
let raiz, n = 0;

/** Copia a base, estraga se pedirem, faz o build de teste e roda os blocos pedidos de testes/navegador.mjs. */
async function jogar(blocos, arquivo, de, para) {
  const dir = join(raiz, `m${n++}`), node = (...args) => rodar(process.execPath, args, 420000, { cwd: dir });
  cpSync(MODELO, dir, { recursive: true });
  symlinkSync(join(BANCADA, 'node_modules'), join(dir, 'node_modules'), 'junction');
  if (arquivo) {
    const f = join(dir, arquivo), texto = readFileSync(f, 'utf8');
    assert.equal(texto.split(de).length, 2, `o trecho a estragar aparece uma vez em ${arquivo}: ${de}`);
    writeFileSync(f, texto.replace(de, () => para));
  }
  const build = await node(VITE, 'build', '--mode', 'teste', '--outDir', 'dist-teste', '--logLevel', 'warn');
  assert.equal(build.status, 0, build.texto);
  return { dir, node, ...await node('testes/navegador.mjs', ...blocos) };
}
before(() => { raiz = pastaTemporaria('forja-base-3d-'); });
after(() => apagarPasta(raiz));

test('a base 3D passa em testes/regras.mjs e testes/navegador.mjs, e o build publicado não leva o gancho', async () => {
  const r = await jogar([]);
  assert.equal(r.status, 0, r.texto);
  assert.equal((r.texto.match(/^ok /gm) ?? []).length, 37, r.texto);
  const regras = await r.node('testes/regras.mjs');
  assert.equal(regras.status, 0, regras.texto);
  const publicado = await r.node(VITE, 'build', '--logLevel', 'warn');
  assert.equal(publicado.status, 0, publicado.texto);
  const js = readdirSync(join(r.dir, 'dist', 'assets')).filter((f) => f.endsWith('.js'));
  assert.ok(js.some((f) => f.startsWith('three-')), `o three.js não saiu em um arquivo só dele: ${js}`);
  for (const f of js) assert.ok(!readFileSync(join(r.dir, 'dist', 'assets', f), 'utf8').includes('__jogo'), `window.__jogo foi parar no build publicado, em ${f}`);
});

// Os arquivos que a base divide com outras skills são cópias: quem conserta a de lá precisa trazer para cá.
test('laco, entrada, telas, guarda, som e qualidade são iguais aos das skills de onde vieram', () => {
  const web2d = join(pasta('game-architecture'), 'assets', 'web-2d'), ler = (...p) => readFileSync(join(...p), 'utf8');
  for (const f of ['laco', 'entrada', 'telas', 'guarda']) assert.equal(ler(MODELO, 'src', `${f}.js`), ler(web2d, 'src', `${f}.js`), `src/${f}.js ficou diferente de game-architecture/assets/web-2d`);
  const semEfeitos = (t) => t.replace(/^const VOLUME = .*$/m, '');
  assert.equal(semEfeitos(ler(MODELO, 'src', 'som.js')), semEfeitos(ler(web2d, 'src', 'som.js')), 'src/som.js ficou diferente de game-architecture/assets/web-2d');
  const copia = ler(MODELO, 'src', 'qualidade.js'), origem = /\/\/ trecho: automatica\n([\s\S]*?)\/\/ fim: automatica/.exec(ler(pasta('performance-triage'), 'scripts', 'qualidade.mjs'))[1];
  assert.equal(copia.slice(copia.indexOf('\n') + 1), origem, 'src/qualidade.js ficou diferente de performance-triage/scripts/qualidade.mjs');
});

// O teste do teste: cada estrago reprova pelo caso certo. O primeiro campo é o bloco de testes/navegador.mjs que o pega.
const ESTRAGOS = [
  ['imagem', 'src/visual/imagem.js', 'for (const p of this.composer?.passes ?? []) p.dispose();', '', 'trocar a qualidade 4 vezes não deixa sobra'],
  ['imagem', 'src/visual/imagem.js', 'c.addPass(new OutputPass());  ', 'c.insertPass(new OutputPass(), 1);  ', 'a cor do chão e da névoa não muda'],
  ['imagem', 'src/visual/imagem.js', 'type: THREE.HalfFloatType, ', '', 'a luz ganha halo no nível alto'],
  ['imagem', 'src/visual/ceu.js', 'tonemapping_fragment: `// nevoa', 'fog_fragment: `// nevoa', 'a cor do chão e da névoa não muda'], // a névoa de volta ao lugar original, depois da curva de luz
  ['imagem', 'src/principal.js', "if (telas.aberta === 'jogo' && guarda.dados.imagem === 'auto') automatica", "if (telas.aberta === 'jogo') automatica", 'o nível que a pessoa escolhe não muda sozinho'],
  ['imagem', 'src/principal.js', 'automatica.quadro(ms);', ';', 'a imagem desce sozinha até a leve'],
  ['celular', 'src/visual/imagem.js', ' this.composer?.setSize(l, a);', '', 'o brilho trabalha na metade da tela'],
  ['celular', 'src/visual/imagem.js', ', Math.sqrt(this.milhoes * 1e6 / (l * a))', '', 'em monitor 4K, nenhum nível passa do teto de pixels'],
  ['celular', 'src/visual/imagem.js', 'Math.min(devicePixelRatio, this.pixels, ', 'Math.min(devicePixelRatio, ', 'o canvas para em 2 pixels por ponto'],
  ['celular', 'src/visual/cena.js', 'Math.max(ABERTURA, 2 * Math.atan(cabe) * 180 / Math.PI)', 'ABERTURA', 'em pé e deitado, cabem 4 m'],
  ['celular', 'src/visual/cena.js', 'camera.aspect = l / a;', 'camera.aspect ||= l / a;', 'girar o celular não estica nada'],
  ['celular', 'src/visual/cena.js', ", touchAction: 'none'", '', 'arrastar no lado esquerdo anda'],
  ['celular', 'src/principal.js', "for (const gesto of ['pointerup', 'keydown'])", "for (const gesto of ['pointerdown', 'keydown'])", 'o primeiro toque começa a partida e solta o som'], // no toque, pointerdown não vale como gesto
  ['regra', 'src/visual/ceu.js', 'sol.target.position.copy(centro); sol.position.copy(centro)', 'sol.position.set(0, 0, 0)', 'o mapa de sombra continua em volta do herói'],
  ['regra', 'src/visual/cena.js', "canvas.addEventListener('webglcontextrestored', () => this.ceu.pintar());", '', 'quando o contexto volta, o céu volta junto'],
  ['regra', 'src/principal.js', "canvas.addEventListener('webglcontextlost', pausar);", '', 'perder o contexto WebGL pausa'],
  ['regra', 'src/visual/mundo.js', '(agora - antes) * alfa', '(agora - antes)', 'entre dois passos, o herói é desenhado no meio'],
  ['regra', 'src/visual/mundo.js', 'o.castShadow = o.receiveShadow = true;', 'o.receiveShadow = true;', 'o herói faz sombra no chão'],
  ['regra', 'src/principal.js', "laco.quadro(dt, (p) => { if (!e.fim) passo(e, entrada.ler(), p); });", 'if (!e.fim) passo(e, entrada.ler(), 1 / 60);', 'anda o mesmo a 30, 60 e 144'],
  ['quebra', 'src/principal.js', "addEventListener('error', (erro) => {", '(() => 0)((erro) => {', 'erro no meio do jogo aparece na tela'],
  ['quebra', 'src/visual/cena.js', 'if (!l || !a) return false;', '', 'abre no quadro de outro site'],
  ['quebra', 'src/principal.js', "if (!erro.filename.startsWith(new URL('.', document.baseURI).href)) return;", '', 'o erro de um anúncio na página não para o jogo'],
  ['quebra', 'src/principal.js', "if (!erro.filename.startsWith(new URL('.', document.baseURI).href)) return;", "if (!erro.filename.startsWith(new URL('.', document.baseURI).href)) return void setTimeout(() => telas.ir('carregando'), 50);", 'o erro de um anúncio na página não para o jogo'], // para, mas só um pouco depois
];
test('o teste da base reprova quando alguém desfaz cada cuidado', async () => {
  const saidas = await emParalelo(ESTRAGOS, 3, ([bloco, arquivo, de, para]) => jogar([bloco], arquivo, de, para));
  const passaram = saidas.flatMap((r, i) => r.status !== 0 && r.texto.split('\n').some((l) => l.startsWith('FALHOU') && l.includes(ESTRAGOS[i][4])) ? [] : [`estragar ${ESTRAGOS[i][1]} (${ESTRAGOS[i][2].slice(0, 50)}) não reprovou "${ESTRAGOS[i][4]}":\n${r.texto}`]);
  assert.equal(passaram.length, 0, passaram.join('\n'));
});

/** Abre uma página com o three.js da bancada e os arquivos de uma cópia da base em /base/, sem Vite. */
async function comThree(dir, f) {
  const servidor = createServer((q, r) => {
    if (q.url === '/') return void r.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><link rel="icon" href="data:,"><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>');
    r.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(q.url.startsWith('/base/') ? join(dir, q.url.slice(6)) : join(BANCADA, 'node_modules', q.url)));
  });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  const navegador = await createRequire(import.meta.url)('playwright').chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try { const p = await navegador.newPage(); await p.goto(`http://127.0.0.1:${servidor.address().port}/`); return await f(p); } finally { await navegador.close(); servidor.close(); }
}

// O que o texto diz do three.js, medido no pacote instalado.
test('three.js: o que cada dispose() deixa na placa, e o alvo próprio do EffectComposer em tela densa', async () => {
  const r = await comThree(MODELO, (p) => p.evaluate(async () => {
    const THREE = await import('three'), pos = 'three/addons/postprocessing/', { EffectComposer } = await import(`${pos}EffectComposer.js`), { RenderPass } = await import(`${pos}RenderPass.js`), { UnrealBloomPass } = await import(`${pos}UnrealBloomPass.js`), { OutputPass } = await import(`${pos}OutputPass.js`), { Reflector } = await import('three/addons/objects/Reflector.js');
    const renderer = new THREE.WebGLRenderer(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), { memory } = renderer.info, saida = {}; camera.position.z = 3; renderer.setSize(160, 90);
    const montar = (alvo, troca = true) => { const c = new EffectComposer(renderer, alvo); for (const x of [new RenderPass(scene, camera), new UnrealBloomPass(new THREE.Vector2(160, 90), 1, 0.2, 1), new OutputPass()]) c.addPass(x); c.passes.at(-1).needsSwap = troca; c.render(); return c; };
    const trocar = (soltar) => { let c = montar(); const antes = memory.textures; for (let i = 0; i < 4; i++) { soltar(c); c = montar(); } const sobra = memory.textures - antes; for (const x of c.passes) x.dispose(); c.dispose(); return sobra; };
    saida.soComposer = trocar((c) => c.dispose()); saida.comPasses = trocar((c) => { for (const x of c.passes) x.dispose(); c.dispose(); });
    let c = montar(); const um = memory.textures; c.render(); saida.segundoAlvo = memory.textures - um; c.dispose(); c = montar(undefined, false); const semTroca = memory.textures; c.render(); saida.semTroca = memory.textures - semTroca;
    renderer.setPixelRatio(2); const tela = renderer.getDrawingBufferSize(new THREE.Vector2()); c = montar(new THREE.WebGLRenderTarget(tela.x, tela.y, { type: THREE.HalfFloatType })); const largura = () => c.passes[1].renderTargetBright.width / tela.x;
    saida.brilho = [largura()]; c.setSize(160, 90); saida.brilho.push(largura());
    const e = new Reflector(new THREE.PlaneGeometry(2, 2)); scene.add(e); renderer.render(scene, camera); const malhas = memory.geometries; scene.remove(e); e.dispose(); saida.reflector = [memory.geometries - malhas]; e.geometry.dispose(); saida.reflector.push(memory.geometries - malhas);
    const sol = new THREE.DirectionalLight(), bloco = () => { const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: new THREE.DataTexture(new Uint8Array([9, 9, 9, 255]), 1, 1) })); m.material.map.needsUpdate = true; m.castShadow = m.receiveShadow = true; return m; }; sol.castShadow = renderer.shadowMap.enabled = true; let m = bloco(); scene.add(sol, m); sol.shadow.mapSize.set(256, 256); renderer.render(scene, camera);
    sol.shadow.mapSize.set(512, 512); renderer.render(scene, camera); saida.sombra = sol.shadow.map.width; // o tamanho novo já vale
    const cheio = [memory.geometries, memory.textures]; scene.remove(m); renderer.render(scene, camera); const tirado = [memory.geometries, memory.textures]; m.geometry.dispose(); m.material.map.dispose(); m.material.dispose(); saida.malha = [tirado.join() === cheio.join(), memory.geometries - cheio[0], memory.textures - cheio[1]];
    return saida;
  }));
  assert.deepEqual(r, { sombra: 512, malha: [true, -1, -1], soComposer: 44, comPasses: 0, segundoAlvo: 1, semTroca: 0, brilho: [1, 0.5], reflector: [0, -1] });
});

/** Usa os trechos que o texto publica, fora do jogo. Devolve os problemas: linha publicada que não rodou também é um. */
const usarTrechos = (dir) => comThree(dir, async (p) => {
  await p.coverage.startJSCoverage();
  const problemas = await p.evaluate(async () => {
    const THREE = await import('three'), { enxertar } = await import('/base/src/visual/material.js'), { Imagem, QUALIDADES } = await import('/base/src/visual/imagem.js'), problemas = [], exigir = (ok, caso) => { if (!ok) problemas.push(caso); };
    const renderer = new THREE.WebGLRenderer(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 2, 0.1, 10); camera.position.z = 2; document.body.append(renderer.domElement); renderer.debug.onShaderError = () => problemas.push('shader não compila');
    const cor = (material) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), material); scene.add(m); renderer.render(scene, camera); const px = new Uint8Array(4), gl = renderer.getContext(); gl.readPixels(80, 40, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); scene.remove(m); return [...px.slice(0, 3)].join(); };
    const brilho = { value: 1 }, conta = { uniforms: { brilho }, fragmento: { common: 'uniform float brilho; vec3 tinta(vec3 c) { return c * brilho; }' } }; // a primeira parte declara, a segunda usa
    const usa = (c) => ({ fragmento: { common: `vec3 pintar() { return tinta(vec3(${c})); }`, color_fragment: 'diffuseColor.rgb = pintar();' } }), novo = (c) => enxertar(new THREE.MeshBasicMaterial(), conta, usa(c));
    renderer.setSize(160, 80); exigir(cor(novo('1., 0., 0.')) === '255,0,0', 'duas partes no mesmo material somam'); exigir(cor(novo('0., 1., 0.')) === '0,255,0', 'dois materiais com partes diferentes não dividem o shader');
    let erro = ''; const calar = console.error; try { cor(enxertar(new THREE.MeshBasicMaterial(), { fragmento: { roughnessmap_fragment: '' } })); } catch (e) { erro = e.message; } console.error = calar; scene.clear(); renderer.setRenderTarget(null); exigir(erro.includes('roughnessmap_fragment'), 'pedaço que o material não tem dá erro, em vez de sumir calado');
    const imagem = new Imagem(renderer, scene, camera); for (const q of QUALIDADES) { imagem.usar(q); imagem.medir(160, 80); imagem.desenhar(1 / 60); } imagem.soltar(); return problemas;
  });
  const coberto = new Map((await p.coverage.stopJSCoverage()).map((c) => [new URL(c.url).pathname, c]));
  for (const o of origensPublicadas(pasta('threejs-workflow'))) { const c = coberto.get(o.replace('assets/base-3d', '/base')); problemas.push(...c ? linhasSemRodar(c.source, [c.functions]) : [`${o} é publicado e nenhum teste o carrega`]); }
  return problemas;
});
test('os trechos publicados rodam fora do jogo, e reprovam quando estragados', async () => {
  assert.deepEqual(await usarTrechos(MODELO), []);
  for (const [de, para, caso] of [["...partes.map((p) => p[qual]?.[nome] ?? '')]", "...partes.map((p) => p[qual]?.[nome] ?? '').reverse()]", 'shader não compila'], ['material.customProgramCacheKey = ', 'const chave = ', 'dois materiais com partes diferentes não dividem o shader'], ['if (!shader.includes(`#include <${nome}>`)) throw', 'if (false) throw', 'pedaço que o material não tem dá erro, em vez de sumir calado']]) {
    const dir = join(raiz, `t${n++}`), f = join(dir, 'src', 'visual', 'material.js'); cpSync(MODELO, dir, { recursive: true });
    const texto = readFileSync(f, 'utf8'); assert.equal(texto.split(de).length, 2, `o trecho a estragar aparece uma vez: ${de}`); writeFileSync(f, texto.replace(de, () => para));
    assert.ok((await usarTrechos(dir)).includes(caso), `estragar "${de.slice(0, 40)}" não reprovou "${caso}"`);
  }
});

/** Junta à base o que outras skills mandam colar nela. Devolve os problemas. */
const colar = (dir) => comThree(dir, (p) => p.evaluate(async () => {
  const THREE = await import('three'), { Ceu } = await import('/base/src/visual/ceu.js'), { folha, relva } = await import('/base/src/visual/material.js'), { nevoaPorAltura } = await import('/base/src/visual/nevoa.js'), { limitarBrilho } = await import('/base/src/visual/verniz.js'), problemas = new Set();
  const renderer = new THREE.WebGLRenderer(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 2, 0.1, 2000), gl = renderer.getContext(); renderer.setSize(160, 80); renderer.debug.onShaderError = () => problemas.add('shader não compila');
  const ceu = new Ceu(renderer, scene); camera.position.y = 2;
  const cor = (material, z = -900) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).scale(-2 * z, -2 * z, 1), material), px = new Uint8Array(4); m.position.z = z; scene.add(m); renderer.render(scene, camera); gl.readPixels(80, 40, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); scene.remove(m); return [...px.slice(0, 3)]; };
  const longe = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i]))), verde = { value: new THREE.Color(0, 1, 0) }; // o ShaderMaterial comum do three.js, com névoa
  const proprio = () => new THREE.ShaderMaterial({ fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { verde }]), vertexShader: '#include <fog_pars_vertex>\nvoid main() { vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}', fragmentShader: 'uniform vec3 verde;\n#include <fog_pars_fragment>\nvoid main() { gl_FragColor = vec4(verde, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}' });
  const igual = (caso) => { const a = cor(proprio(), -150), b = cor(new THREE.MeshBasicMaterial({ color: verde.value }), -150); if (longe(a, b) > 2 || a[0] < 60) problemas.add(`${caso}: ${a} e ${b}`); };
  igual('o ShaderMaterial recebe a névoa dos outros'); cor(folha(0x2c4630), -5);
  const liso = relva(), fosco = relva(); liso.roughnessMap = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); liso.roughnessMap.needsUpdate = true; if (longe(cor(liso, -5), cor(fosco, -5)) < 5) problemas.add('o roughnessMap posto na relva vale');
  const antes = cor(liso, -5); limitarBrilho(liso, 100); if (longe(cor(liso, -5), antes) > 2) problemas.add('limitarBrilho mantém o que enxertar pôs');
  nevoaPorAltura(THREE, { altura: 3, cor: [0.4, 0.3, 0.5], direcao: ceu.sol.position.toArray() }); for (const o of [liso, fosco]) o.dispose(); cor(relva(), -5); igual('depois de nevoaPorAltura, o ShaderMaterial recebe a névoa dos outros');
  return [...problemas];
}));
test('o que as outras skills mandam colar funciona na base, e o teste reprova quando ela não deixa', async () => {
  const copia = (arquivo, de, para) => {
    const dir = join(raiz, `c${n++}`), visual = join(dir, 'src', 'visual'); cpSync(MODELO, dir, { recursive: true });
    cpSync(join(pasta('volumetric-light'), 'demo', 'nevoa.js'), join(visual, 'nevoa.js')); cpSync(join(pasta('clear-coat'), 'demo', 'demo.js'), join(visual, 'verniz.js'));
    if (arquivo) { const f = join(visual, arquivo), texto = readFileSync(f, 'utf8'); assert.equal(texto.split(de).length, 2, `o trecho a estragar aparece uma vez em ${arquivo}: ${de}`); writeFileSync(f, texto.replace(de, () => para)); }
    return dir;
  };
  assert.deepEqual(await colar(copia()), []);
  for (const [arquivo, de, para, caso] of [
    ['ceu.js', 'tonemapping_fragment: `// nevoa\\n#ifdef', 'opaque_fragment: `${THREE.ShaderChunk.opaque_fragment}\\n#ifdef', 'o ShaderMaterial recebe a névoa dos outros'],
    ['ceu.js', '`// nevoa\\n#ifdef', '`#ifdef', 'shader não compila'],
    ['material.js', '#ifdef USE_INSTANCING', '#if 1', 'shader não compila'],
    ['material.js', 'roughnessFactor *= mix', 'roughnessFactor = mix', 'o roughnessMap posto na relva vale'],
    ['verniz.js', 'antes.compilar.call(material, sh, renderer);', '', 'limitarBrilho mantém o que enxertar pôs'],
  ]) { const r = await colar(copia(arquivo, de, para)); assert.ok(r.some((x) => x.startsWith(caso)), `estragar ${arquivo} (${de.slice(0, 40)}) não reprovou "${caso}": ${r}`); }
});
