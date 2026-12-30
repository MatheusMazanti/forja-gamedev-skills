// A mesma pista, subindo um degrau por vez, na ordem da tabela "A ordem" do SKILL.md.
import { comRuido, carroHeroi, direcaoDoSol, SHADER_POCA, grade } from './pecas.js';
import { ceuPorCodigo, relevo, ruido, textura } from './pecas.js';
export const meta = { titulo: 'Escada visual', legendaAntes: 'ponto de partida' };

export async function setup({ THREE, scene, camera, rng, util }) {
  scene.background = new THREE.Color(0x9fd0ee);
  const amb = new THREE.AmbientLight(0xffffff, 1.6), sol = new THREE.DirectionalLight(0xffffff, 1.4); sol.position.set(4, 10, 6); scene.add(amb, sol);
  const pista = new THREE.Mesh(new THREE.PlaneGeometry(9, 100), new THREE.MeshStandardMaterial({ color: 0x77787a, roughness: 0.9 })); pista.rotation.x = -Math.PI / 2; pista.position.z = -40;
  const geo = new THREE.PlaneGeometry(90, 100, 90, 50), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), d = Math.max(0, Math.abs(x) - 4.6); p.setZ(i, -0.05 + d * d * 0.012 + 1.6 * util.fbm((x / 90 + 0.5) % 1, (p.getY(i) / 100 + 0.5) % 1, 9) * Math.min(1, d / 6)); }
  geo.computeVertexNormals();
  const terra = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x6fae4a, roughness: 1 })); terra.rotation.x = -Math.PI / 2; terra.position.z = -40;
  const arv = util.floresta(130, rng, { largura: 7, espalha: 22, fundo: 80, cor: 0x3f9a4a }), carro = util.carro(0x1f55d0); carro.position.z = 0.4;
  scene.add(pista, terra, arv, carro);
  for (let i = 0; i < 16; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 2.6), new THREE.MeshStandardMaterial({ color: 0xd9a92c })); f.rotation.x = -Math.PI / 2; f.position.set(0, 0.008, 6 - i * 5.5); scene.add(f); }
  camera.position.set(1.5, 1.7, 6.2); camera.lookAt(0.1, 0.95, -5);
  cena = scene; texto = await (await fetch(new URL('../SKILL.md', import.meta.url))).text(); // o check compara a demo com o que a skill ensina
  return { amb, sol, pista, terra, arv, carro };
}

const forma = { nome: 'high-poly hero', skills: ['high-poly-hero'], async fazer(ctx, e) { const n = await carroHeroi(ctx, 0x1f55d0); n.position.copy(e.carro.position); ctx.scene.remove(e.carro); ctx.scene.add(n); e.carro = n; } };

const superficie = { nome: 'procedural noise', skills: ['procedural-noise'], fazer(_, { pista, terra }) {
  comRuido(pista.material, 'vec2 p = vMundo.xz; float m = fbm(p*.18), d = fbm(p*1.3+40.), g = ruido(p*60.)*.6+ruido(p*27.)*.4; diffuseColor.rgb *= .12 + .7*m + .45*d + .5*(g-.5);');
  comRuido(terra.material, 'vec2 p = vMundo.xz; vec2 t = p + 3.*vec2(fbm(p*.15), fbm(p*.15+9.)); float s = smoothstep(.45,.62,fbm(t*.2)); vec3 g = mix(vec3(.05,.09,.02), vec3(.2,.22,.07), fbm(p*1.7)); diffuseColor.rgb = mix(g, vec3(.24,.16,.09), s)*(.75+.5*ruido(p*20.));'); } };

const ceu = { nome: 'HDRI sky', skills: ['hdri-sky'], fazer({ THREE, scene, renderer }, { amb, sol, arv }) {
  renderer.toneMapping = THREE.NoToneMapping;
  const hdr = ceuPorCodigo(THREE, { tipo: THREE.FloatType, direcao: [0.42, 0.17, -0.9], sol: 9, topo: [0.2, 0.24, 0.5], horizonte: [1.35, 0.68, 0.36], chao: [0.2, 0.17, 0.17], corSol: [1.5, 0.85, 0.4] });
  scene.background = scene.environment = hdr; scene.remove(amb); arv.material.color.set(0x2a3a24);
  sol.position.copy(direcaoDoSol(THREE, hdr)).multiplyScalar(40); sol.color.set(0xffa860); sol.intensity = 4; } };

const sombra = { nome: 'soft shadows', skills: ['soft-shadows'], fazer({ THREE, scene, renderer }, { sol, pista, terra, carro }) {
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 }); sol.shadow.camera.updateProjectionMatrix(); sol.shadow.radius = 3; sol.shadow.normalBias = 0.05;
  carro.traverse((o) => { o.castShadow = true; }); pista.receiveShadow = terra.receiveShadow = true; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); } };

const reflexo = { nome: 'clear coat + planar reflection', skills: ['clear-coat', 'planar-reflections'], async fazer({ THREE, scene, width, height, addon }, { carro }) {
  Object.assign(carro.userData.tinta, { clearcoat: 1, clearcoatRoughness: 0.05, needsUpdate: true });
  const { Reflector } = await addon('objects/Reflector.js'), g = new THREE.PlaneGeometry(9, 100); { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 4); }
  const r = new Reflector(g, { textureWidth: width, textureHeight: height, clipBias: 0.003, shader: SHADER_POCA }); r.material.transparent = true;
  r.material.uniforms.mascara.value = textura(THREE, 256, (u, v) => [1 - THREE.MathUtils.clamp((relevo(u, v) - 0.5) / 0.05, 0, 1), 0, 0]); r.material.uniforms.ondas.value = textura(THREE, 128, (u, v) => [ruido(u, v, 8, 3), ruido(u, v, 8, 4), 0]);
  r.rotation.x = -Math.PI / 2; r.position.set(0, 0.014, -40); scene.add(r); } };

// Névoa por distância, calculada em cada material. Não é a marcha de raios da volumetric-light, e o rótulo diz isso.
const ar = { nome: 'distance fog', skills: ['volumetric-light'], fazer({ THREE, scene }) { scene.fog = new THREE.FogExp2(0xe6a479, 0.021); scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); } };

const brilho = { nome: 'emissive bloom + ACES', skills: ['emissive-bloom', 'tone-mapping'], async fazer(ctx, e) {
  const { THREE, scene, camera, renderer, width, height, addon } = ctx;
  for (const x of [-0.46, 0.46]) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.3, 18), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.2, 1.4) })); m.rotation.x = Math.PI / 2; m.position.set(x, 0.42, 2.75); e.carro.add(m); }
  const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all(['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'OutputPass'].map((n) => addon(`postprocessing/${n}.js`)));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.85;
  e.composer = new EffectComposer(renderer); e.composer.addPass(new RenderPass(scene, camera)); e.composer.addPass(new UnrealBloomPass(new THREE.Vector2(width, height), 0.2, 0.1, 2.2)); e.composer.addPass(new OutputPass());
  ctx.render = (dt) => e.composer.render(dt); } };

const cor = { nome: 'color grading', skills: ['color-grading'], async fazer({ THREE, addon }, e) {
  const { LUTPass } = await addon('postprocessing/LUTPass.js'), n = 32, d = new Uint8Array(n ** 3 * 4);
  for (let b = 0, i = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++, i += 4) d.set([...grade(r / (n - 1), g / (n - 1), b / (n - 1)).map((x) => Math.round(x * 255)), 255], i);
  const lut = new THREE.Data3DTexture(d, n, n, n); lut.minFilter = lut.magFilter = THREE.LinearFilter; lut.needsUpdate = true; e.composer.addPass(new LUTPass({ lut, intensity: 0.8 })); } };

export const passos = [forma, superficie, ceu, sombra, reflexo, ar, brilho, cor];

let cena, texto = '';
/** Linhas de uma tabela do SKILL.md: [[célula, célula, ...], ...]. */
const tabela = (titulo) => (texto.split(`## ${titulo}\n`)[1] ?? '').split('\n## ')[0].split('\n').filter((l) => /^\| *\d/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));

export function check({ etapas, depois }) {
  const ordem = tabela('A ordem'), medido = tabela('O que cada degrau mudou na demo');
  const degrau = (p) => Number(ordem.find((l) => p.skills.every((s) => l[2].includes(`\`${s}\``)))?.[0] ?? NaN);
  const feitos = passos.map(degrau), semQuadro = ordem.map((l) => Number(l[0])).filter((n) => n > 0 && !feitos.includes(n));
  const linha = (e) => medido.find((l) => l[1] === e.nome), pct = (l) => Number.parseFloat(l?.[2].replace(',', '.'));
  const fora = performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname).filter((u) => u.startsWith('/plugins/') && !u.startsWith(new URL('..', import.meta.url).pathname));
  return [
    { nome: 'todos os degraus foram aplicados', ok: etapas.length === passos.length, detalhe: `${etapas.length} de ${passos.length}` },
    ...etapas.map((e) => ({ nome: `${e.nome} mudou a imagem`, ok: e.dif.media > 0.004, detalhe: `${(e.dif.media * 100).toFixed(1)}% em média` })),
    { nome: 'o resultado não estourou', ok: depois.fracEstourada < 0.08, detalhe: `${(depois.fracEstourada * 100).toFixed(1)}%` },
    { nome: 'a demo segue a ordem que a skill ensina', ok: feitos.every((n, i) => n >= (feitos[i - 1] ?? 1)), detalhe: `degraus ${feitos.join(', ')}` },
    { nome: 'a demo abre só com os arquivos desta skill', ok: !fora.length, detalhe: fora.join(', ') || 'nenhum arquivo de outra pasta' },
    { nome: 'cada degrau usa só o que vem no plugin', ok: passos.every((p) => !/\butil\b/.test(p.fazer.toString())), detalhe: passos.filter((p) => /\butil\b/.test(p.fazer.toString())).map((p) => p.nome).join(', ') || 'nenhum chama a bancada' },
    { nome: 'o rótulo do quadro diz a névoa que foi usada', ok: etapas.every((e) => !/volumetric/.test(e.nome) || !cena.fog?.isFogExp2), detalhe: cena.fog?.isFogExp2 ? 'FogExp2, por distância' : 'sem FogExp2' },
    { nome: 'a skill avisa quais degraus não têm quadro', ok: semQuadro.every((n) => medido.some((l) => Number(l[0]) === n && /sem quadro/.test(l[2]))), detalhe: `sem quadro: ${semQuadro.join(', ')}` },
    { nome: 'a tabela da skill traz os números medidos', ok: etapas.every((e) => Math.abs(pct(linha(e)) - e.dif.media * 100) < 0.5), detalhe: etapas.map((e) => `${e.nome} ${linha(e)?.[2] ?? 'fora da tabela'}`).join('; ') },
  ];
}
