// Mesmos objetos. Antes: céu de cor única e luz ambiente genérica. Depois: céu HDR ilumina, reflete e define o sol.
export const meta = { titulo: 'HDRI sky', legendaAntes: 'cor de fundo + ambiente', legendaDepois: 'céu HDR + sol alinhado' };

const SOL = [0.55, 0.16, -0.8]; // direção do sol desenhado no céu

/** Direção do sol em um equiretangular float, na convenção do three.js: o meio da mancha em volta do pixel mais claro. */
export function direcaoDoSol(THREE, textura) {
  const { data, width: w, height: h } = textura.image; // precisa ser FloatType
  const luz = (n) => 0.2126 * data[n * 4] + 0.7152 * data[n * 4 + 1] + 0.0722 * data[n * 4 + 2];
  let claro = 0;
  for (let n = 1; n < w * h; n++) if (luz(n) > luz(claro)) claro = n;
  const minimo = luz(claro) / 2, fila = [claro], visto = new Uint8Array(w * h), soma = new THREE.Vector3(), p = new THREE.Vector3();
  while (fila.length) { // anda de vizinho em vizinho: nuvem, janela ou brilho na água, longe do sol, ficam de fora
    const n = fila.pop(), x = n % w, v = (Math.floor(n / w) + 0.5) / h;
    if (visto[n] || !(luz(n) > minimo)) continue;
    visto[n] = 1; fila.push(n - w, n + w, n - x + (x + 1) % w, n - x + (x + w - 1) % w); // a imagem emenda nos lados
    const fi = ((x + 0.5) / w) * 2 * Math.PI - Math.PI, lat = ((textura.flipY ? 1 - v : v) - 0.5) * Math.PI; // .hdr carregado vem com flipY
    soma.addScaledVector(p.set(Math.cos(lat) * Math.cos(fi), Math.sin(lat), Math.cos(lat) * Math.sin(fi)), Math.cos(lat));
  }
  return soma.normalize();
}

export function setup({ THREE, scene, camera, renderer, rng, util }) {
  renderer.toneMapping = THREE.AgXToneMapping;
  scene.background = new THREE.Color(0x9ec3dc);
  const ambiente = new THREE.AmbientLight(0xffffff, 1.4);
  const luz = new THREE.DirectionalLight(0xffffff, 1.5); luz.position.set(3, 8, 5);
  scene.add(ambiente, luz);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0xdfe5ec, roughness: 0.8 }));
  chao.rotation.x = -Math.PI / 2; scene.add(chao, util.floresta(90, rng));
  const carro = util.carro(); carro.position.set(-0.4, 0, 0); carro.rotation.y = 0.35; scene.add(carro);
  const bola = new THREE.Mesh(new THREE.SphereGeometry(0.7, 48, 32), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.05 }));
  bola.position.set(2.4, 0.7, 1.4); scene.add(bola);
  camera.position.set(0.8, 1.9, 6.6); camera.lookAt(0.3, 1.1, -2);
  return { ambiente, luz };
}

export function apply({ THREE, scene, util }, { ambiente, luz }) {
  const ceu = util.ceuHDR({ direcao: SOL, sol: 300, topo: [0.16, 0.22, 0.5], horizonte: [1.5, 0.75, 0.4], chao: [0.35, 0.33, 0.4], corSol: [1, 0.62, 0.32], w: 512, h: 256 });
  ceu.mapping = THREE.EquirectangularReflectionMapping; // sem isto a imagem vira papel de parede plano
  scene.background = scene.environment = ceu;           // o renderer gera o PMREM sozinho
  scene.remove(ambiente);                               // o céu substitui a luz ambiente fixa
  luz.position.copy(direcaoDoSol(THREE, ceu)).multiplyScalar(30);
  luz.color.set(0xffb066); luz.intensity = 3;
}

// Aponta uma câmera para onde a luz vem e mede a quantos graus do centro está o sol que aparece no céu.
export function measure({ THREE, scene, renderer, util }, { luz }) {
  const n = 256, abertura = 40, alvo = new THREE.WebGLRenderTarget(n, n, { type: THREE.FloatType }), px = new Float32Array(n * n * 4);
  const cam = new THREE.PerspectiveCamera(abertura, 1, 0.1, 1); cam.position.set(0, 100, 0); cam.lookAt(luz.position.clone().add(cam.position));
  renderer.setRenderTarget(alvo); renderer.render(scene, cam); renderer.setRenderTarget(null);
  renderer.readRenderTargetPixels(alvo, 0, 0, n, n, px); alvo.dispose();
  let sx = 0, sy = 0, s = 0;
  for (let i = 0; i < n * n; i++) if (px[i * 4] > 50) { sx += i % n; sy += Math.floor(i / n); s++; } // só o disco do sol passa de 50
  const desvio = Math.hypot(sx / s - (n - 1) / 2, sy / s - (n - 1) / 2) / (n / 2) * Math.tan(abertura / 2 * Math.PI / 180);
  // O mesmo sol, agora com um brilho forte na água, 27° abaixo dele. A média dos dois apontaria para o vazio no meio.
  const ceu = util.ceuHDR({ direcao: SOL, sol: 300 }), agua = util.ceuHDR({ direcao: [0.55, -0.3, -0.8], sol: 200 });
  ceu.image.data.forEach((v, i, d) => { d[i] = v + agua.image.data[i]; });
  const comBrilho = direcaoDoSol(THREE, ceu).angleTo(new THREE.Vector3(...SOL).normalize()) * 180 / Math.PI;
  return { desvioDoSol: s ? Math.atan(desvio) * 180 / Math.PI : null, desvioComBrilho: comBrilho };
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'a luz vem do sol que aparece no céu', ok: depois.desvioDoSol !== null && depois.desvioDoSol < 1, detalhe: depois.desvioDoSol === null ? 'o sol não está onde a luz aponta' : `${depois.desvioDoSol.toFixed(2)}° de desvio` },
    { nome: 'um brilho forte na água não desvia o sol', ok: depois.desvioComBrilho < 1, detalhe: `${depois.desvioComBrilho.toFixed(2)}° de desvio` },
    { nome: 'a luz da cena inteira mudou', ok: dif.fracMudou > 0.8, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels` },
    { nome: 'há mais contraste', ok: depois.luzDesvio > antes.luzDesvio, detalhe: `${antes.luzDesvio.toFixed(3)} → ${depois.luzDesvio.toFixed(3)}` },
    { nome: 'nenhum objeto novo', ok: depois.geometrias <= antes.geometrias + 2, detalhe: `${antes.geometrias} → ${depois.geometrias}` },
  ];
}
