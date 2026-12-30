// Neve jogada pelas rodas. Antes: 400 esferas cinza, uma malha por partícula. Depois: 1600 partículas macias em uma chamada.
export const meta = { titulo: 'Particles', legendaAntes: '400 esferas soltas', legendaDepois: '1.600 partículas, 1 chamada', frames: 60 };
const VIDA = 0.9, G = 7;

// Posição como função fechada do tempo: sem estado, sem alocação, e o mesmo quadro em qualquer máquina.
function particula(rng, i, total) {
  const roda = i % 2 ? 0.85 : -0.85;
  return { nasce: (i / total) * VIDA, x: roda, vx: Math.sign(roda) * (0.3 + rng() * 1.6), vy: 1.2 + rng() * 2.6, vz: 2 + rng() * 4.5, tam: 0.05 + rng() ** 3 * 0.32, giro: rng() * 6.28 };
}

// trecho: spray
/** a: x inicial e velocidade (vx, vy, vz). b: nascimento, tamanho, giro e sorteio. Quatro números por partícula em cada lista. */
export function criarSpray(THREE, a, b, { vida, g }) {
  const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.attributes.position);
  geo.setAttribute('uv', base.attributes.uv);
  geo.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4));
  geo.setAttribute('b', new THREE.InstancedBufferAttribute(b, 4));
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, // com depthWrite, os retângulos recortam uns aos outros
    uniforms: { tempo: { value: 0 }, vida: { value: vida }, g: { value: g }, luz: { value: new THREE.Color(1, 0.96, 0.9) }, sombra: { value: new THREE.Color(0.62, 0.7, 0.85) } },
    vertexShader: /* glsl */`
      attribute vec4 a, b; uniform float tempo, vida, g; varying vec2 vUv; varying float vAlfa;
      void main(){
        float t = mod(tempo + vida - b.x, vida), k = t / vida;                           // idade em segundos e de 0 a 1
        vec3 p = vec3(a.x + a.y * t, max(.03, .15 + a.z * t - g * t * t * .5), 1.4 + a.w * t);
        float s = b.y * (1. + 2.2 * k), c = cos(b.z + t * 2.), n = sin(b.z + t * 2.);   // cresce e gira
        vec4 v = viewMatrix * modelMatrix * vec4(p, 1.);
        v.xy += mat2(c, n, -n, c) * position.xy * s;                                     // sempre de frente para a câmera
        vAlfa = smoothstep(0., .08, k) * pow(1. - k, 1.5) * mix(1., .35, step(.16, b.y)); // as grandes são mais fracas
        vUv = uv;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying float vAlfa; uniform vec3 luz, sombra;
      void main(){
        vec2 q = vUv - .5; float d = 1. - smoothstep(.08, .5, length(q)); if (d * vAlfa < .01) discard; // círculo que some na borda
        gl_FragColor = vec4(mix(sombra, luz, smoothstep(-.3, .3, q.y - q.x * .5)), d * vAlfa);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const spray = new THREE.Mesh(geo, material);
  spray.frustumCulled = false; // a caixa calculada é a do retângulo 1×1 na origem: fora da tela, o jato todo sumiria
  return spray;
}
// fim: spray

export function setup({ THREE, scene, camera, rng, util }) {
  scene.background = new THREE.Color(0x9fb6d0); scene.fog = new THREE.Fog(0x9fb6d0, 20, 70);
  scene.add(new THREE.HemisphereLight(0xdbe8ff, 0x7f8794, 1.7));
  const sol = new THREE.DirectionalLight(0xffdcb0, 2.2); sol.position.set(-6, 5, -4); scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ color: 0xd9e0ea, roughness: 0.95 })); chao.rotation.x = -Math.PI / 2;
  scene.add(chao, util.floresta(80, rng), util.carro(0xb8461a));
  const geo = new THREE.SphereGeometry(1, 8, 6), mat = new THREE.MeshStandardMaterial({ color: 0xd0d4da }), grupo = new THREE.Group(), dados = [];
  for (let i = 0; i < 400; i++) { const d = particula(rng, i, 400), m = new THREE.Mesh(geo, mat); m.scale.setScalar(d.tam * 0.5); grupo.add(m); dados.push(d); }
  scene.add(grupo);
  camera.position.set(0.9, 1.9, 7); camera.lookAt(0, 0.8, -1);
  return { grupo, dados, spray: null };
}

export function update(_, { grupo, dados, spray }, t) {
  if (spray) { spray.material.uniforms.tempo.value = t; return; }
  grupo.children.forEach((m, i) => { const d = dados[i], a = ((t + VIDA - d.nasce) % VIDA); m.position.set(d.x + d.vx * a, Math.max(0.03, 0.15 + d.vy * a - G * a * a / 2), 1.4 + d.vz * a); });
}

export function apply({ THREE, scene, rng }, estado) {
  const N = 1600, a = new Float32Array(N * 4), b = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) { const d = particula(rng, i, N); a.set([d.x, d.vx, d.vy, d.vz], i * 4); b.set([d.nasce, d.tam, d.giro, rng()], i * 4); }
  const spray = criarSpray(THREE, a, b, { vida: VIDA, g: G });
  scene.remove(estado.grupo); scene.add(spray); estado.spray = spray;
}

// O spray sozinho em fundo preto: na câmera da demo, com os retângulos gravando profundidade, e de uma câmera que não vê a origem dele.
export function measure({ THREE, renderer, scene, camera, width: w, height: h }, { spray }) {
  if (!spray) return {};
  const c = document.createElement('canvas'), preto = new THREE.Scene(); c.width = w; c.height = h; preto.background = new THREE.Color(0); preto.add(spray);
  const g = c.getContext('2d', { willReadFrequently: true });
  const contar = () => { // pixels acesos, a parte deles que acende de leve (borda macia) e a soma da luz
    renderer.render(preto, camera); g.drawImage(renderer.domElement, 0, 0); const px = g.getImageData(0, 0, w, h).data; let n = 0, leves = 0, luz = 0;
    for (let i = 0; i < px.length; i += 4) { luz += px[i]; if (px[i] > 8) { n++; if (px[i] < 120) leves++; } }
    return { n, leves: leves / Math.max(1, n), luz };
  };
  const r = { spray: contar() }, lugar = camera.position.clone(), giro = camera.quaternion.clone(), usado = spray.material.depthWrite;
  spray.material.depthWrite = true; r.semCorte = r.spray.luz / contar().luz; spray.material.depthWrite = usado;
  camera.position.set(0.9, 1.6, 2.6); camera.lookAt(0.9, 0.3, 5); r.longe = contar().n; // de costas para o carro e para a origem
  camera.position.copy(lugar); camera.quaternion.copy(giro); scene.add(spray); renderer.render(scene, camera);
  return r;
}

export function check({ antes, depois, dif }) {
  const { spray = { n: 0, leves: 0 }, semCorte = 0, longe = 0 } = depois;
  return [
    { nome: '4 vezes mais partículas em uma chamada', ok: antes.chamadas - depois.chamadas > 250, detalhe: `${antes.chamadas} → ${depois.chamadas} chamadas` },
    { nome: 'o efeito aparece', ok: dif.fracMudou > 0.04 && spray.n > 5000, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels mudaram; o spray sozinho acende ${spray.n}` },
    { nome: 'a borda das partículas é macia', ok: spray.leves > 0.5, detalhe: `${(spray.leves * 100).toFixed(0)}% dos pixels acendem só de leve` },
    { nome: 'os retângulos não recortam uns aos outros', ok: semCorte > 1.1, detalhe: `${semCorte.toFixed(2)} vez a neve que sobra com depthWrite ligado` },
    { nome: 'o jato aparece mesmo com a origem fora da tela', ok: longe > 2000, detalhe: `${longe} pixels` },
  ];
}
