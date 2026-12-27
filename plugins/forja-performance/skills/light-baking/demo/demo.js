// Túnel com 24 lâmpadas. Antes: 24 luzes calculadas em cada pixel, todo quadro. Depois: nenhuma, a luz está em uma textura.
export const meta = { titulo: 'Light baking', legendaAntes: '24 luzes dinâmicas', legendaDepois: '0 luzes, lightmap' };
const L = 60, LARG = 8, ALT = 5;

/** Soma a luz de cada lâmpada em cada texel da face. ponto(u,v) devolve a posição no mundo; n é a normal. */
export function assarFace(THREE, w, h, ponto, n, luzes, ambiente) {
  const px = new Float32Array(w * h * 4), d = new THREE.Vector3();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = ponto((x + 0.5) / w, (y + 0.5) / h); let r = ambiente[0], g = ambiente[1], b = ambiente[2];
    for (const l of luzes) {
      d.subVectors(l.position, p); const dist = d.length(), cos = Math.max(0, d.dot(n) / dist);
      const janela = Math.max(0, 1 - (dist / l.distance) ** 4) ** 2, i = (l.intensity * cos * janela) / Math.max(dist * dist, 0.01); // mesma queda do PointLight
      r += l.color.r * i; g += l.color.g * i; b += l.color.b * i;
    }
    px.set([r, g, b, 1], (y * w + x) * 4);
  }
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat, THREE.FloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export function setup({ THREE, scene, camera, renderer, util }) {
  renderer.toneMapping = THREE.AgXToneMapping; scene.background = new THREE.Color(0x05060a);
  const amb = new THREE.AmbientLight(0x33405a, 1.2); scene.add(amb);
  const cor = util.textura(256, (u, v) => { const g = 0.4 + 0.25 * util.fbm(u, v, 8) - (Math.abs(((v * 8) % 1) - 0.5) > 0.47 ? 0.2 : 0); return [g, g * 0.97, g * 0.9]; }, { cor: true });
  const V = (x, y, z) => new THREE.Vector3(x, y, z), faces = [];
  const face = (w, h, pos, rot, normal, ponto, rep) => { const map = cor.clone(); map.repeat.set(...rep); map.needsUpdate = true; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map })); m.position.copy(pos); m.rotation.set(...rot); scene.add(m); faces.push({ m, normal, ponto, w, h }); };
  face(LARG, L, V(0, 0, -L / 2), [-Math.PI / 2, 0, 0], V(0, 1, 0), (u, v) => V((u - 0.5) * LARG, 0, -v * L), [2, 15]);
  face(LARG, L, V(0, ALT, -L / 2), [Math.PI / 2, 0, 0], V(0, -1, 0), (u, v) => V((u - 0.5) * LARG, ALT, (v - 1) * L), [2, 15]);
  face(L, ALT, V(-LARG / 2, ALT / 2, -L / 2), [0, Math.PI / 2, 0], V(1, 0, 0), (u, v) => V(-LARG / 2, v * ALT, -u * L), [15, 1]);
  face(L, ALT, V(LARG / 2, ALT / 2, -L / 2), [0, -Math.PI / 2, 0], V(-1, 0, 0), (u, v) => V(LARG / 2, v * ALT, (u - 1) * L), [15, 1]);
  const luzes = [];
  for (let i = 0; i < 24; i++) { const l = new THREE.PointLight(i % 3 ? 0xffc27a : 0xff8a4a, 9, 14); l.position.set(i % 2 ? 2.6 : -2.6, ALT - 0.5, -2 - Math.floor(i / 2) * 5); scene.add(l); luzes.push(l); const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 1.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(l.color).multiplyScalar(4) })); b.position.copy(l.position); b.position.y += 0.3; scene.add(b); }
  camera.position.set(0.5, 1.7, -1); camera.lookAt(0, 1.9, -20);
  return { faces, luzes, amb };
}

export function apply({ THREE, scene }, { faces, luzes, amb }) {
  const a = [amb.color.r, amb.color.g, amb.color.b].map((c) => c * amb.intensity);
  for (const { m, normal, ponto, w, h } of faces) {
    const t = 8 / Math.max(1, Math.max(w, h) / 32); // cerca de 4 texels por metro
    const lm = assarFace(THREE, Math.max(32, Math.round(w * t)), Math.max(32, Math.round(h * t)), ponto, normal, luzes, a);
    m.material = new THREE.MeshBasicMaterial({ map: m.material.map, lightMap: lm, lightMapIntensity: 1 }); // sem conta de luz no shader
  }
  luzes.forEach((l) => scene.remove(l)); scene.remove(amb);
}

export function measure({ scene }) { let n = 0; scene.traverse((o) => { n += o.isLight ? 1 : 0; }); return { luzes: n }; }
export function check({ antes, depois, dif }) {
  return [
    { nome: 'nenhuma luz dinâmica', ok: antes.luzes === 25 && depois.luzes === 0, detalhe: `${antes.luzes} → ${depois.luzes} luzes` },
    { nome: 'a imagem é quase a mesma', ok: dif.media < 0.02, detalhe: `diferença média ${(dif.media * 100).toFixed(2)}%` },
  ];
}
