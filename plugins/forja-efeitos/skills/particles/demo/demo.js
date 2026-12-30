// Neve jogada pelas rodas. Antes: 400 esferas cinza, uma malha por partícula. Depois: 1600 partículas macias em uma chamada.
import * as efeitos2d from './efeitos-2d.js'; // a parte de references/2d.md

export const meta = { titulo: 'Particles', legendaAntes: '400 esferas soltas', legendaDepois: '1.600 partículas, 1 chamada', frames: 60 };
const VIDA = 0.9, G = 7, RODA = { x: 0.85, y: 0.15, z: 1.4 };

// trecho: spray
/** Spray em um buffer circular: cada partícula guarda onde, quando e com que velocidade nasceu. O emissor anda, e o que já está no ar fica no mundo. */
export function criarSpray(THREE, { max = 1600, vida = 0.9, g = 7, abre = 1.5, rng = Math.random } = {}) { // s, m/s², m/s
  const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.attributes.position);
  geo.setAttribute('uv', base.attributes.uv);
  const lista = (nome) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(nome, a); return a; };
  const onde = lista('onde'), vai = lista('vai'); // onde: x, y, z e a hora em que nasceu. vai: velocidade e tamanho
  const tempo = { value: 0 }, p = new THREE.Vector3();
  let vez = 0, dt = 0;
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, // com depthWrite, os retângulos recortam uns aos outros
    uniforms: { tempo, vida: { value: vida }, g: { value: g }, luz: { value: new THREE.Color(1, 0.96, 0.9) }, sombra: { value: new THREE.Color(0.62, 0.7, 0.85) } },
    vertexShader: /* glsl */`
      attribute vec4 onde, vai; uniform float tempo, vida, g; varying vec2 vUv; varying float vAlfa;
      void main(){
        float t = tempo - onde.w, k = t / vida, giro = float(gl_InstanceID) * 2.4 + t * 2.; // idade em segundos e de 0 a 1
        if (k > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }                      // já morreu: vai para fora da tela
        vec3 p = onde.xyz + vai.xyz * t - vec3(0., g * t * t * .5, 0.);
        p.y = max(onde.y - .12, p.y);                                                    // não afunda no chão de onde saiu
        float s = vai.w * (1. + 2.2 * k), c = cos(giro), n = sin(giro);                  // cresce e gira
        vec4 v = viewMatrix * vec4(p, 1.);                                               // sem modelMatrix: a conta já está no mundo
        v.xy += mat2(c, n, -n, c) * position.xy * s;                                     // sempre de frente para a câmera
        vAlfa = smoothstep(0., .08, k) * pow(1. - k, 1.5) * mix(1., .35, step(.16, vai.w)); // as grandes são mais fracas
        vAlfa *= smoothstep(.5, 2.5, -v.z);                                              // colada na câmera, uma só cobriria a tela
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
  return {
    spray,
    passo(s) { dt = s; tempo.value += s; }, // uma vez por quadro, antes de emitir
    /** Um por roda. parte: quanto do buffer é dele. */
    emissor(parte = 1) {
      const antes = new THREE.Vector3(Infinity); let sobra = 0;
      return (forca, lugar, vel) => { // forca de 0 a 1; lugar e vel, em metros e m/s do mundo
        if (antes.distanceTo(lugar) > 5) antes.copy(lugar); // primeiro quadro, ou teleporte: não risque o caminho
        sobra += Math.min(1, Math.max(0, forca)) * parte * max / vida * dt; // na força total, o buffer dá uma volta por vida: ninguém é apagado antes da hora
        const n = Math.floor(sobra); sobra -= n;
        for (let i = 0; i < n; i++, vez = (vez + 1) % max) {
          const f = (i + rng()) / n, torto = () => (rng() * 2 - 1) * abre;
          p.lerpVectors(antes, lugar, f); // espalhadas pelo caminho deste quadro: a 100 km/h são 46 cm, e juntas fariam tufos
          onde.setXYZW(vez, p.x, p.y, p.z, tempo.value - dt * (1 - f));
          vai.setXYZW(vez, vel.x + torto(), vel.y + torto(), vel.z + torto(), 0.05 + rng() ** 3 * 0.32); // muitas pequenas, poucas grandes
        }
        if (n) onde.needsUpdate = vai.needsUpdate = true;
        antes.copy(lugar);
      };
    },
  };
}
// fim: spray

export function setup({ THREE, scene, camera, rng, util }) {
  scene.background = new THREE.Color(0x9fb6d0); scene.fog = new THREE.Fog(0x9fb6d0, 20, 70);
  scene.add(new THREE.HemisphereLight(0xdbe8ff, 0x7f8794, 1.7));
  const sol = new THREE.DirectionalLight(0xffdcb0, 2.2); sol.position.set(-6, 5, -4); scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ color: 0xd9e0ea, roughness: 0.95 })); chao.rotation.x = -Math.PI / 2;
  scene.add(chao, util.floresta(80, rng), util.carro(0xb8461a));
  const geo = new THREE.SphereGeometry(1, 8, 6), mat = new THREE.MeshStandardMaterial({ color: 0xd0d4da }), grupo = new THREE.Group(), dados = [];
  for (let i = 0; i < 400; i++) {
    const lado = i % 2 ? 1 : -1, m = new THREE.Mesh(geo, mat); m.scale.setScalar(0.03 + 0.1 * rng()); grupo.add(m);
    dados.push({ nasce: (i / 400) * VIDA, x: lado * RODA.x, vx: lado * (0.3 + rng() * 1.6), vy: 1.2 + rng() * 2.6, vz: 2 + rng() * 4.5 });
  }
  scene.add(grupo);
  camera.position.set(0.9, 1.9, 7); camera.lookAt(0, 0.8, -1);
  return { grupo, dados, andar: null };
}

export function update(_, { grupo, dados, andar }, t, dt) {
  if (andar) { andar(dt); return; }
  grupo.children.forEach((m, i) => { const d = dados[i], a = ((t + VIDA - d.nasce) % VIDA); m.position.set(d.x + d.vx * a, Math.max(0.03, RODA.y + d.vy * a - G * a * a / 2), RODA.z + d.vz * a); });
}

export function apply({ THREE, scene, rng }, estado) {
  // trecho: uso
  const { spray, passo, emissor } = criarSpray(THREE, { max: 1600, vida: 0.9, g: 7, rng });
  scene.add(spray); // na cena, e não no carro
  const rodas = [-1, 1].map((lado) => ({ emitir: emissor(0.5), lugar: new THREE.Vector3(lado * 0.85, 0.15, 1.4), vel: new THREE.Vector3(lado * 1.1, 2.5, 3) }));
  const cadaQuadro = (dt, forca) => { // mova lugar e vel de cada roda antes de chamar
    passo(dt);
    for (const { emitir, lugar, vel } of rodas) emitir(forca, lugar, vel);
  };
  // fim: uso
  scene.remove(estado.grupo); Object.assign(estado, { spray, andar: (dt) => cadaQuadro(dt, 1) });
}

const DT = 1 / 60;
/** Um pneu a 100 km/h por 1,2 s em linha reta, soltando neve sem velocidade nem peso, e depois 0,3 s sem soltar nada. Devolve onde cada partícula viva está, em metros. */
function rastro(THREE, criarRng, { fps = 60, forca = 1, depois = 0.3 } = {}) {
  const s = criarSpray(THREE, { max: 1600, vida: 0.9, g: 0, abre: 0, rng: criarRng(3) }), emitir = s.emissor(), lugar = new THREE.Vector3(0, 0.15, 0), parada = new THREE.Vector3(), v = 100 / 3.6;
  const rodar = (t, f) => { for (let q = 0; q < Math.round(t * fps); q++) { s.passo(1 / fps); lugar.z -= v / fps; emitir(f, lugar, parada); } };
  rodar(1.2, forca); const fim = lugar.z; rodar(depois, 0);
  const a = s.spray.geometry.attributes.onde.array, agora = s.spray.material.uniforms.tempo.value, vivas = [];
  for (let i = 0; i < 1600; i++) if (agora - a[i * 4 + 3] <= 0.9) vivas.push(a[i * 4 + 2] - fim);
  return { ...s, vivas, andou: Math.abs(lugar.z - fim), v };
}
/** O mesmo rastro em pixels, visto de cima: a que distância do lugar onde o pneu parou de soltar ele começa, em metros. */
function comecoNaTela({ THREE, renderer, criarRng }, prender) {
  const cena = new THREE.Scene(), olho = new THREE.OrthographicCamera(-16, 16, 1, -1, 0, 20), n = 640, alvo = new THREE.WebGLRenderTarget(n, 40), px = new Uint8Array(n * 160);
  const { spray, v } = rastro(THREE, criarRng), fim = -v * 1.2; cena.background = new THREE.Color(0); cena.add(spray);
  if (prender) { const a = spray.geometry.attributes.onde.array; for (let i = 2; i < a.length; i += 4) a[i] = fim - v * 0.3; } // como faria uma origem única: tudo nasce onde o pneu está agora
  olho.position.set(0, 10, fim); olho.up.set(1, 0, 0); olho.lookAt(0, 0, fim); renderer.setRenderTarget(alvo); renderer.render(cena, olho); renderer.setRenderTarget(null); renderer.readRenderTargetPixels(alvo, 0, 0, n, 40, px); alvo.dispose();
  let maior = -Infinity, menor = Infinity; for (let i = 0; i < px.length; i += 4) if (px[i] > 20) { const m = ((i / 4) % n) / n * 32 - 16; maior = Math.max(maior, m); menor = Math.min(menor, m); }
  return [menor, maior];
}

/** Duas fotos da mesma derrapagem em curva, a 14 m/s: com uma origem só e com o buffer circular. */
function painelDoRastro({ THREE, renderer, scene, camera, criarRng, util, width: w, height: h }) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), carro = util.carro(0xb8461a), s = criarSpray(THREE, { rng: criarRng(5) }), lugar = new THREE.Vector3(), vel = new THREE.Vector3(), guardado = [camera.position.clone(), camera.quaternion.clone()];
  c.width = w * 2 + 4; c.height = h; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, h); g.font = '600 18px sans-serif';
  const rodas = [-1, 1].map((lado) => ({ lado, emitir: s.emissor(0.5) })), antigo = scene.children.filter((o) => o.isGroup || o.geometry?.isInstancedBufferGeometry); antigo.forEach((o) => { o.visible = false; });
  for (let q = 0; q < 90; q++) {
    const a = q * DT * 14 / 11, frente = new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a)); carro.position.set(-11 * Math.sin(a), 0, 11 * Math.cos(a) - 11); // círculo de 11 m de raio, com o bico 26° para dentro
    carro.rotation.y = Math.PI / 2 - a - 0.45; carro.updateMatrixWorld(); s.passo(DT);
    for (const { lado, emitir } of rodas) emitir(1, carro.localToWorld(lugar.set(lado * 0.85, 0.15, 1.4)), vel.copy(frente).multiplyScalar(3).add({ x: Math.sin(a) * -2, y: 2.4, z: Math.cos(a) * 2 }));
  }
  scene.add(carro, s.spray); camera.position.set(carro.position.x + 1, 6.5, carro.position.z + 13); camera.lookAt(carro.position.x + 3.5, 0, carro.position.z + 3);
  const foto = (x, texto) => { renderer.render(scene, camera); g.drawImage(renderer.domElement, x, 0); g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x + 10, 10, g.measureText(texto).width + 20, 30); g.fillStyle = '#fff'; g.fillText(texto, x + 20, 31); };
  foto(w + 4, 'buffer circular: a neve fica no caminho');
  const { onde } = s.spray.geometry.attributes; for (let i = 0; i < onde.count; i++) { carro.localToWorld(lugar.set(i % 2 ? 0.85 : -0.85, 0.15, 1.4)); onde.setXYZ(i, lugar.x, lugar.y, lugar.z); } onde.needsUpdate = true;
  foto(0, 'uma origem só: o jato anda com o carro');
  scene.remove(carro, s.spray); antigo.forEach((o) => { o.visible = true; }); camera.position.copy(guardado[0]); camera.quaternion.copy(guardado[1]);
  return c.toDataURL('image/jpeg', 0.82);
}

// O spray sozinho em fundo preto: na câmera da demo, com os retângulos gravando profundidade, e de uma câmera que não vê a origem dele.
export function measure(ctx, { spray }) {
  const { THREE, renderer, scene, camera, criarRng, width: w, height: h } = ctx;
  if (!spray) return { efeitos: efeitos2d.medir(criarRng), paineis: { 'efeitos-2d': efeitos2d.painel(criarRng) } }; // não depende do antes e do depois: mede uma vez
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
  const tamanhos = spray.geometry.attributes.vai.array.filter((x, i) => i % 4 === 3); r.pequenas = tamanhos.filter((x) => x < 0.1).length / tamanhos.length;
  // Uma partícula parada, vista de perto: a largura dela com 10% e com 60% da vida.
  const uma = criarSpray(THREE, { max: 1, vida: 1, g: 0, abre: 0, rng: () => 0.999 }), n = 128, alvo = new THREE.WebGLRenderTarget(n, n), olho = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, 9), px = new Uint8Array(n * n * 4);
  uma.passo(1); uma.emissor()(1, new THREE.Vector3(0, 1, 0), new THREE.Vector3());
  preto.remove(spray); preto.add(uma.spray); olho.position.set(0, 1, 5);
  r.larguras = [0.1, 0.5].map((passa) => {
    uma.passo(passa); renderer.setRenderTarget(alvo); renderer.render(preto, olho); renderer.setRenderTarget(null); renderer.readRenderTargetPixels(alvo, 0, 0, n, n, px);
    let colunas = 0; for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) if (px[(y * n + x) * 4] > 0) { colunas++; break; }
    const luz = px.filter((x, i) => i % 4 === 0 && x > 0), pico = Math.max(...luz); r.macia = luz.filter((x) => x < 0.6 * pico).length / luz.length; // parte dela que é borda
    return colunas;
  });
  camera.position.copy(lugar); camera.quaternion.copy(giro); scene.add(spray); renderer.render(scene, camera);
  // Emissor andando.
  const cheio = rastro(THREE, criarRng, { depois: 0 }), metros = new Set(cheio.vivas.map((z) => Math.floor(z * 10))); // caixinhas de 10 cm com alguma partícula
  r.rastro = { solto: comecoNaTela(ctx), preso: comecoNaTela(ctx, true), vivas: cheio.vivas.length, buracos: 1 - metros.size / 250, porFps: [30, 120].map((fps) => rastro(THREE, criarRng, { fps, depois: 0 }).vivas.length), meia: rastro(THREE, criarRng, { forca: 0.5, depois: 0 }).vivas.length, nada: rastro(THREE, criarRng, { forca: 0, depois: 0 }).vivas.length };
  r.paineis = { rastro: painelDoRastro(ctx) };
  return r;
}

export function check({ antes, depois, dif }) {
  const { spray = { n: 0, leves: 0 }, semCorte = 0, longe = 0, rastro = {} } = depois, { solto = [], preso = [], buracos = 1, vivas = 0, meia, nada, porFps = [] } = rastro;
  return [
    { nome: '4 vezes mais partículas em uma chamada', ok: antes.chamadas - depois.chamadas > 250, detalhe: `${antes.chamadas} → ${depois.chamadas} chamadas` },
    { nome: 'o efeito aparece', ok: dif.fracMudou > 0.04 && spray.n > 5000, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels mudaram; o spray sozinho acende ${spray.n}` },
    { nome: 'a borda das partículas é macia', ok: spray.leves > 0.5 && depois.macia > 0.4, detalhe: `${(spray.leves * 100).toFixed(0)}% dos pixels do jato acendem só de leve; em uma partícula, ${(depois.macia * 100).toFixed(0)}%` },
    { nome: 'os retângulos não recortam uns aos outros', ok: semCorte > 1.1, detalhe: `${semCorte.toFixed(2)} vez a neve que sobra com depthWrite ligado` },
    { nome: 'a maioria das partículas é pequena', ok: depois.pequenas > 0.45, detalhe: `${(depois.pequenas * 100).toFixed(0)}% têm menos de 10 cm` },
    { nome: 'a partícula cresce durante a vida', ok: depois.larguras?.[1] > depois.larguras?.[0] * 1.3, detalhe: `largura de ${depois.larguras?.[0]} px com 10% da vida e ${depois.larguras?.[1]} px com 60%` },
    { nome: 'o jato aparece mesmo com a origem fora da tela', ok: longe > 2000, detalhe: `${longe} pixels` },
    { nome: 'com o emissor andando, a neve fica onde nasceu', ok: solto[0] < 1 && solto[0] > -1 && preso[1] < -7, detalhe: `pneu a 100 km/h, 0,3 s depois de parar de soltar: o rastro começa a ${solto[0]?.toFixed(1)} m de onde parou; com uma origem só, estaria a ${preso[0]?.toFixed(1)} m` },
    { nome: 'a 100 km/h o rastro não tem buracos', ok: buracos < 0.02, detalhe: `${(buracos * 100).toFixed(1)}% dos trechos de 10 cm sem partícula` },
    { nome: 'a emissão segue a força e não o FPS', ok: Math.abs(meia / vivas - 0.5) < 0.02 && nada === 0 && porFps.every((x) => Math.abs(x / vivas - 1) < 0.02) && vivas > 1590, detalhe: `vivas: ${vivas} com força 1, ${meia} com 0,5 e ${nada} com 0; a 30 e a 120 FPS, ${porFps.join(' e ')}` },
    ...efeitos2d.conferir(antes),
  ];
}
