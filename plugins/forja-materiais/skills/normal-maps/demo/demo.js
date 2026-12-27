// Asfalto com rachaduras e sulcos de pneu sob sol rasante. Só a normal muda; a malha fica igual.
export const meta = { titulo: 'Normal maps', legendaAntes: 'sem normal map', legendaDepois: 'com normal map' };

// Altura procedural que repete sem emenda: grão, dois sulcos com desenho de banda e rachaduras.
export function gerarAltura(n, rng, sulcos = true) {
  const grade = 32, base = Float32Array.from({ length: grade * grade }, rng);
  const suave = (t) => t * t * (3 - 2 * t);
  const ruido = (u, v, f) => {
    const x = u * f, y = v * f, xi = Math.floor(x), yi = Math.floor(y), fx = suave(x - xi), fy = suave(y - yi);
    const p = (a, b) => base[(((b % f) + f) % f % grade) * grade + (((a % f) + f) % f % grade)];
    return (p(xi, yi) * (1 - fx) + p(xi + 1, yi) * fx) * (1 - fy) + (p(xi, yi + 1) * (1 - fx) + p(xi + 1, yi + 1) * fx) * fy;
  };
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n;
    let a = 0.55 + 0.25 * (ruido(u, v, 8) - 0.5) + 0.3 * (ruido(u, v, 32) - 0.5);
    a -= Math.max(0, 1 - Math.abs(ruido(u, v, 4) - 0.5) * 40) * 0.35; // rachadura: curva de nível do ruído
    if (sulcos) for (const c of [0.25, 0.75]) {
      const d = Math.abs(u - c);
      if (d < 0.07) a -= 0.25 + 0.2 * (Math.sin((v * 24 + d * 30) * Math.PI * 2) > 0 ? 1 : 0);
    }
    h[y * n + x] = Math.min(1, Math.max(0, a));
  }
  return h;
}

export function normalDeAltura(THREE, altura, n, forca = 4) {
  const px = new Uint8Array(n * n * 4);
  const h = (x, y) => altura[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (h(x - 1, y) - h(x + 1, y)) * forca;
    const dy = (h(x, y - 1) - h(x, y + 1)) * forca;
    const inv = 1 / Math.hypot(dx, dy, 1);
    const i = (y * n + x) * 4;
    px[i] = (dx * inv * 0.5 + 0.5) * 255;
    px[i + 1] = (dy * inv * 0.5 + 0.5) * 255;
    px[i + 2] = (inv * 0.5 + 0.5) * 255;
    px[i + 3] = 255;
  }
  const t = new THREE.DataTexture(px, n, n);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

export function setup({ THREE, scene, camera }) {
  scene.background = new THREE.Color(0xd9a27a);
  scene.add(new THREE.HemisphereLight(0xffd9b8, 0x4a4038, 0.9));
  const sol = new THREE.DirectionalLight(0xffd2a0, 9);
  sol.position.set(-8, 2.2, -3); // cerca de 15° do horizonte
  scene.add(sol);
  const material = new THREE.MeshStandardMaterial({ color: 0x8a8683, roughness: 0.75 });
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(8, 12), material);
  chao.rotation.x = -Math.PI / 2;
  scene.add(chao);
  const rocha = new THREE.Mesh(new THREE.SphereGeometry(0.9, 48, 32), material.clone());
  rocha.position.set(1.7, 0.85, 0.2);
  scene.add(rocha);
  camera.position.set(0, 1.9, 4.2);
  camera.lookAt(0, -0.1, 0.2);
  return { material, rocha };
}

export function apply({ THREE, rng }, { material, rocha }) {
  const n = 512, mapa = normalDeAltura(THREE, gerarAltura(n, rng), n, 5);
  mapa.repeat.set(3, 4);
  material.normalMap = mapa;
  material.needsUpdate = true;
  const daRocha = normalDeAltura(THREE, gerarAltura(n, rng, false), n, 5);
  daRocha.repeat.set(2, 1);
  rocha.material.normalMap = daRocha;
  rocha.material.normalScale.set(0.8, 0.8);
  rocha.material.needsUpdate = true;
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'o relevo aparece na luz', ok: dif.fracMudou > 0.3 && depois.luzDesvio > antes.luzDesvio, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels mudaram` },
    { nome: 'a malha continua igual', ok: antes.triangulos === depois.triangulos, detalhe: `${depois.triangulos} triângulos` },
    { nome: 'o brilho médio não disparou', ok: Math.abs(antes.luzMedia - depois.luzMedia) < 0.12, detalhe: `${antes.luzMedia.toFixed(2)} → ${depois.luzMedia.toFixed(2)}` },
  ];
}
