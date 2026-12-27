// A mesma pista, subindo um degrau por vez. Reaproveita o código das outras skills.
import { comRuido } from '../../../../forja-materiais/skills/procedural-noise/demo/demo.js';
import { SHADER_POCA } from '../../../../forja-iluminacao/skills/planar-reflections/demo/demo.js';
import { direcaoDoSol } from '../../../../forja-iluminacao/skills/hdri-sky/demo/demo.js';
import { carroHeroi } from '../../../../forja-geometria/skills/high-poly-hero/demo/demo.js';
import { grade } from '../../../../forja-efeitos/skills/color-grading/demo/demo.js';
export const meta = { titulo: 'Escada visual', legendaAntes: 'ponto de partida' };

export function setup({ THREE, scene, camera, rng, util }) {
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
  return { amb, sol, pista, terra, arv, carro };
}

const poca = (util) => (u, v) => 1 - Math.min(1, Math.max(0, (util.fbm(u, v, 3, 5, 11) - 0.5) / 0.05));

export const passos = [
  { nome: 'procedural noise', fazer(_, { pista, terra }) {
    comRuido(pista.material, 'vec2 p = vMundo.xz; float m = fbm(p*.18), d = fbm(p*1.3+40.), g = ruido(p*60.)*.6+ruido(p*27.)*.4; diffuseColor.rgb *= .12 + .7*m + .45*d + .5*(g-.5);');
    comRuido(terra.material, 'vec2 p = vMundo.xz; vec2 t = p + 3.*vec2(fbm(p*.15), fbm(p*.15+9.)); float s = smoothstep(.45,.62,fbm(t*.2)); vec3 g = mix(vec3(.05,.09,.02), vec3(.2,.22,.07), fbm(p*1.7)); diffuseColor.rgb = mix(g, vec3(.24,.16,.09), s)*(.75+.5*ruido(p*20.));'); } },
  { nome: 'HDRI sky', fazer({ THREE, scene, renderer, util }, { amb, sol, arv }) {
    renderer.toneMapping = THREE.NoToneMapping;
    const ceu = util.ceuHDR({ direcao: [0.42, 0.17, -0.9], sol: 9, topo: [0.2, 0.24, 0.5], horizonte: [1.35, 0.68, 0.36], chao: [0.2, 0.17, 0.17], corSol: [1.5, 0.85, 0.4], w: 512, h: 256 });
    scene.background = scene.environment = ceu; scene.remove(amb); arv.material.color.set(0x2a3a24);
    sol.position.copy(direcaoDoSol(THREE, ceu)).multiplyScalar(40); sol.color.set(0xffa860); sol.intensity = 4; } },
  { nome: 'soft shadows', fazer({ THREE, scene, renderer }, { sol, pista, terra }) {
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 }); sol.shadow.camera.updateProjectionMatrix(); sol.shadow.radius = 3; sol.shadow.normalBias = 0.05;
    pista.receiveShadow = terra.receiveShadow = true; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); } },
  { nome: 'high-poly + clear coat', async fazer(ctx, e) { const n = await carroHeroi(ctx, 0x1f55d0); n.position.copy(e.carro.position); n.traverse((o) => { o.castShadow = true; }); ctx.scene.remove(e.carro); ctx.scene.add(n); e.carro = n; } },
  { nome: 'roughness + reflection', async fazer({ THREE, scene, width, height, addon, util }) {
    const { Reflector } = await addon('objects/Reflector.js'), g = new THREE.PlaneGeometry(9, 100); { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 4); }
    const r = new Reflector(g, { textureWidth: width, textureHeight: height, clipBias: 0.003, shader: SHADER_POCA }); r.material.transparent = true;
    r.material.uniforms.mascara.value = util.textura(256, poca(util)); r.material.uniforms.ondas.value = util.textura(128, (u, v) => [util.ruido(u, v, 8, 3), util.ruido(u, v, 8, 4), 0]);
    r.rotation.x = -Math.PI / 2; r.position.set(0, 0.014, -40); scene.add(r); } },
  { nome: 'volumetric fog', fazer({ THREE, scene }) { scene.fog = new THREE.FogExp2(0xe6a479, 0.021); scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); } },
  { nome: 'emissive bloom + ACES', async fazer(ctx, e) {
    const { THREE, scene, camera, renderer, width, height, addon } = ctx;
    for (const x of [-0.46, 0.46]) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.3, 18), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.2, 1.4) })); m.rotation.x = Math.PI / 2; m.position.set(x, 0.42, 2.75); e.carro.add(m); }
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all(['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'OutputPass'].map((n) => addon(`postprocessing/${n}.js`)));
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.85;
    e.composer = new EffectComposer(renderer); e.composer.addPass(new RenderPass(scene, camera)); e.composer.addPass(new UnrealBloomPass(new THREE.Vector2(width, height), 0.2, 0.1, 2.2)); e.composer.addPass(new OutputPass());
    ctx.render = (dt) => e.composer.render(dt); } },
  { nome: 'color grading', async fazer({ THREE, addon }, e) {
    const { LUTPass } = await addon('postprocessing/LUTPass.js'), n = 32, d = new Uint8Array(n ** 3 * 4);
    for (let b = 0, i = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++, i += 4) d.set([...grade(r / (n - 1), g / (n - 1), b / (n - 1)).map((x) => Math.round(x * 255)), 255], i);
    const lut = new THREE.Data3DTexture(d, n, n, n); lut.minFilter = lut.magFilter = THREE.LinearFilter; lut.needsUpdate = true; e.composer.addPass(new LUTPass({ lut, intensity: 0.8 })); } },
];

export function check({ etapas, depois }) {
  return [
    { nome: 'todos os degraus foram aplicados', ok: etapas.length === passos.length, detalhe: `${etapas.length} de ${passos.length}` },
    ...etapas.map((e) => ({ nome: `${e.nome} mudou a imagem`, ok: e.dif.media > 0.004, detalhe: `${(e.dif.media * 100).toFixed(1)}% em média` })),
    { nome: 'o resultado não estourou', ok: depois.fracEstourada < 0.08, detalhe: `${(depois.fracEstourada * 100).toFixed(1)}%` },
  ];
}
