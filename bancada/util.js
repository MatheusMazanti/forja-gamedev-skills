// Utilitários das demos, disponíveis em ctx.util. Tudo é determinístico e repete sem emenda.
import * as THREE from 'three';

const hash = (x, y, s) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const curva = (t) => t * t * (3 - 2 * t);
const mod = (a, n) => ((a % n) + n) % n;

/** Ruído de valor em [0,1]. u e v em [0,1); f é o número inteiro de células por repetição. */
export function ruido(u, v, f, semente = 1) {
  const x = u * f, y = v * f, xi = Math.floor(x), yi = Math.floor(y), a = curva(x - xi), b = curva(y - yi);
  const p = (i, j) => hash(mod(i, f), mod(j, f), semente);
  return (p(xi, yi) * (1 - a) + p(xi + 1, yi) * a) * (1 - b) + (p(xi, yi + 1) * (1 - a) + p(xi + 1, yi + 1) * a) * b;
}

/** Soma de oitavas: cada uma dobra a frequência e reduz a amplitude pela metade. */
export function fbm(u, v, f, oitavas = 5, semente = 1) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oitavas; i++) { s += a * ruido(u, v, f << i, semente + i); n += a; a /= 2; }
  return s / n;
}

function preparar(t, cor) {
  t.colorSpace = cor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Textura n×n a partir de fn(u,v) => número ou [r,g,b], em [0,1]. cor=true marca como sRGB. */
export function textura(n, fn, { cor = false } = {}) {
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const c = fn(x / n, y / n), i = (y * n + x) * 4;
    for (let k = 0; k < 3; k++) px[i + k] = Math.max(0, Math.min(255, (Array.isArray(c) ? c[k] : c) * 255));
    px[i + 3] = 255;
  }
  return preparar(new THREE.DataTexture(px, n, n), cor);
}

/** Normal map (OpenGL, Y+) a partir de altura fn(u,v) => [0,1]. */
export function normalDe(n, fn, forca = 4) {
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = fn(x / n, y / n);
  const g = (x, y) => h[mod(y, n) * n + mod(x, n)];
  return textura(n, (u, v) => {
    const x = Math.round(u * n), y = Math.round(v * n);
    const dx = (g(x - 1, y) - g(x + 1, y)) * forca, dy = (g(x, y - 1) - g(x, y + 1)) * forca, i = 1 / Math.hypot(dx, dy, 1);
    return [dx * i * 0.5 + 0.5, dy * i * 0.5 + 0.5, i * 0.5 + 0.5];
  });
}

/** Céu equiretangular HDR: gradiente com sol. direcao aponta da cena para o sol. */
export function ceuHDR({ direcao = [0.5, 0.25, -0.8], topo = [0.25, 0.45, 0.9], horizonte = [1, 0.75, 0.5], chao = [0.12, 0.1, 0.09], sol = 60, corSol = [1, 0.8, 0.55], w = 256, h = 128 } = {}) {
  const d = new THREE.Vector3(...direcao).normalize(), v = new THREE.Vector3(), px = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // Mesma convenção de equirectUv do three.js: v=1 no topo, u = atan2(z,x)/2π + 0,5.
    const fi = (x + 0.5) / w * 2 * Math.PI - Math.PI, lat = ((y + 0.5) / h - 0.5) * Math.PI;
    v.set(Math.cos(lat) * Math.cos(fi), Math.sin(lat), Math.cos(lat) * Math.sin(fi));
    const t = Math.max(0, v.y) ** 0.5, halo = Math.max(0, v.dot(d)), i = (y * w + x) * 4;
    for (let k = 0; k < 3; k++) {
      const c = v.y >= 0 ? horizonte[k] * (1 - t) + topo[k] * t : chao[k];
      px[i + k] = c + corSol[k] * (0.8 * halo ** 24 + sol * Math.min(1, Math.max(0, (halo - 0.9965) / 0.0025)));
    }
    px[i + 3] = 1;
  }
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat, THREE.FloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Passe de tela cheia: { material, uniforms, desenhar(alvo) }. */
export function passe(renderer, fragmentShader, uniforms) {
  const cena = new THREE.Scene(), cam = new THREE.Camera();
  const material = new THREE.ShaderMaterial({ fragmentShader, uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }' });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  cena.add(quad);
  return { material, uniforms: material.uniforms, desenhar(alvo = null) { renderer.setRenderTarget(alvo); renderer.render(cena, cam); renderer.setRenderTarget(null); } };
}

/** Alvo HDR (half float), com textura de profundidade opcional. */
export function alvo(w, h, { profundidade = false, samples = 4 } = {}) {
  const a = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples });
  if (profundidade) { a.depthTexture = new THREE.DepthTexture(w, h); a.depthTexture.type = THREE.UnsignedIntType; }
  return a;
}

/** Carro genérico de blocos arredondados, olhando para -z. Devolve um Group. */
export function carro(cor = 0xd8641e) {
  const g = new THREE.Group(), pint = new THREE.MeshStandardMaterial({ color: cor, roughness: 0.4, metalness: 0.2 });
  const preto = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.35 }), borracha = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.95 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  add(new THREE.BoxGeometry(1.8, 0.55, 4, 1, 1, 1), pint, 0, 0.62, 0);
  add(new THREE.BoxGeometry(1.5, 0.5, 1.9), preto, 0, 1.12, 0.15);
  add(new THREE.BoxGeometry(1.42, 0.08, 1.7), pint, 0, 1.4, 0.15);
  for (const x of [-0.65, 0.65]) add(new THREE.BoxGeometry(0.4, 0.14, 0.06), new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1a10, emissiveIntensity: 1 }), x, 0.72, 2.0).name = 'lanterna';
  for (const x of [-0.85, 0.85]) for (const z of [-1.25, 1.25]) add(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 24), borracha, x, 0.36, z).rotation.z = Math.PI / 2;
  return g;
}

/** Pinheiros instanciados em torno de um corredor central. */
export function floresta(n, rng, { largura = 5, fundo = 60, espalha = 22, cor = 0x2f4a34 } = {}) {
  const geo = new THREE.ConeGeometry(1, 3.4, 9); geo.translate(0, 2.4, 0);
  const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: cor, roughness: 1 }), n), o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const lado = i % 2 ? 1 : -1, e = 0.8 + rng() * 1.1;
    o.position.set(lado * (largura + rng() * espalha), 0, 6 - rng() * fundo);
    o.scale.set(e, e * (0.9 + rng() * 0.6), e); o.rotation.y = rng() * 6.3; o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  }
  m.castShadow = m.receiveShadow = true;
  return m;
}
