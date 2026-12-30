#!/usr/bin/env node
// Seguimento de câmera independente do FPS: zona morta, antecipação, amortecimento crítico e perseguição de veículo.   Uso: node camera.mjs --teste

/** Mola com amortecimento crítico: chega rápido e não passa do ponto. estado = { v: 0 }; tempo ≈ segundos até alcançar. */
export function seguir(atual, alvo, estado, tempo, dt) {
  const w = 2 / Math.max(1e-4, tempo), x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = atual - alvo, t = (estado.v + w * d) * dt;
  estado.v = (estado.v - w * t) * e;
  return alvo + (d + t) * e;
}
/** Dentro da zona morta a câmera não se mexe; fora dela, segue só o excesso. */
export const zonaMorta = (camera, alvo, meia) => (Math.abs(alvo - camera) <= meia ? camera : alvo - Math.sign(alvo - camera) * meia);
/** Olha à frente na direção do movimento, limitado. */
export const antecipar = (velocidade, segundos = 0.4, max = 3) => Math.max(-max, Math.min(max, velocidade * segundos));
/** FOV que abre com a velocidade. */
export const fovPorVelocidade = (v, vmax, min = 60, max = 78) => min + (max - min) * Math.min(1, Math.max(0, v / vmax)) ** 1.5;
/** Personagem a pé, um eixo: zona morta, antecipação e mola na posição. cam: { x, mola: { v: 0 } }. */
// trecho: a-pe
export function acompanhar(cam, jogador, dt, tempo = 0.2) {
  const alvo = zonaMorta(cam.x, jogador.x + antecipar(jogador.vx), 0.8);
  cam.x = seguir(cam.x, alvo, cam.mola, tempo, dt); // a velocidade da mola fica guardada em cam.mola.v
}
// fim: a-pe

/** Veículo: amortece o ângulo e o recuo no referencial do alvo, e a posição sai deles. alvo: { x, z, ang, vx, vz } já interpolado, com a frente em (cos ang, sen ang) e a velocidade nos eixos do mundo. */
// trecho: perseguir
export function perseguir(cam, alvo, dt, { tempo = 0.25, recuo = 6, folga = 1.5, altura = 2.2, olhar = 0.4, vmax = 64 } = {}) {
  const falta = Math.atan2(Math.sin(alvo.ang - cam.ang), Math.cos(alvo.ang - cam.ang)); // pelo lado curto, senão ela dá a volta ao cruzar 180°
  cam.ang = seguir(cam.ang, cam.ang + falta, cam.molaAng, tempo, dt);
  const rapidez = Math.min(1, Math.hypot(alvo.vx, alvo.vz) / vmax);
  cam.recuo = seguir(cam.recuo, recuo + folga * rapidez, cam.molaRecuo, tempo, dt); // recua um pouco com a velocidade, até a folga
  cam.x = alvo.x - Math.cos(cam.ang) * cam.recuo;
  cam.y = (alvo.y ?? 0) + altura;
  cam.z = alvo.z - Math.sin(cam.ang) * cam.recuo;
  cam.mira = { x: alvo.x + alvo.vx * olhar, z: alvo.z + alvo.vz * olhar }; // para onde apontar
}
export const novaPerseguicao = (alvo, recuo = 6) => ({ x: alvo.x, y: 0, z: alvo.z, ang: alvo.ang, recuo, molaAng: { v: 0 }, molaRecuo: { v: 0 } });
// fim: perseguir

/** Leva o resultado para a câmera do three.js, uma vez por quadro, depois de perseguir(). */
// trecho: enquadrar
export function enquadrar(camera, cam, alvo) {
  camera.position.set(cam.x, cam.y, cam.z);
  camera.lookAt(cam.mira.x, alvo.y ?? 0, cam.mira.z); // na altura do carro
  camera.fov = fovPorVelocidade(Math.hypot(alvo.vx, alvo.vz), 64); // em m/s: 60° parado, 78° a 64 m/s (230 km/h)
  camera.updateProjectionMatrix(); // sem isto, o FOV novo não aparece
}
// fim: enquadrar

async function testar() {
  const falhas = [], certo = (c, m) => { if (!c) falhas.push(m); }, perto = (v, alvo, folga, m) => certo(Math.abs(v - alvo) < folga, `${m}: ${v.toFixed(3)}, esperado ${alvo}`);
  // A mola contra o lerp por quadro, 0,3 s depois de o alvo pular 10 m. O valor exato da mola crítica é 10 × (1 − 3,4 × e^−2,4) = 6,92.
  const rodar = (fps) => { let x = 0, maior = 0; const s = { v: 0 }; for (let i = 0; i < fps * 2; i++) { x = seguir(x, 10, s, 0.25, 1 / fps); maior = Math.max(maior, x); if (i === Math.round(fps * 0.3) - 1) s.aos = x; } return [s.aos, maior]; };
  const [a, ma] = rodar(30), [b, mb] = rodar(240);
  perto(a, 6.915, 0.02, 'a mola depende do FPS, a 30'); perto(b, 6.915, 0.02, 'a mola depende do FPS, a 240'); certo(Math.max(ma, mb) <= 10.0001 && Math.min(ma, mb) > 9.99, 'a mola passou do alvo ou não chegou nele');
  const ingenuo = (fps, segundos = 0.3) => { let x = 0; for (let i = 0; i < fps * segundos; i++) x += (10 - x) * 0.1; return x; }, demora = (fps) => { let x = 0, n = 0; for (; x < 9; n++) x += (10 - x) * 0.1; return n / fps; };
  perto(ingenuo(30), 6.13, 0.01, 'lerp por quadro a 30'); perto(ingenuo(240), 9.99, 0.01, 'lerp por quadro a 240'); perto(demora(60) / demora(240), 4, 1e-9, 'quantas vezes o lerp é mais rápido a 240 que a 60');
  certo(zonaMorta(0, 0.4, 0.5) === 0 && zonaMorta(0, 2, 0.5) === 1.5 && zonaMorta(0, -2, 0.5) === -1.5 && zonaMorta(10, 10.4, 0.5) === 10 && zonaMorta(10, 12, 0.5) === 11.5, 'zona morta');
  certo(antecipar(100) === 3 && antecipar(-100) === -3 && antecipar(5) === 2, 'antecipação sem limite ou para o lado errado');
  certo(fovPorVelocidade(0, 50) === 60 && fovPorVelocidade(99, 50) === 78, 'FOV fora da faixa'); perto(fovPorVelocidade(32, 64), 66.4, 0.1, 'FOV a meia velocidade');
  // A mola na posição do mundo fica para trás cerca de velocidade × tempo.
  for (const [v, tempo, atras] of [[6, 0.15, 0.87], [64, 0.25, 15.5]]) { let cam = 0, x = 0; const m = { v: 0 }; for (let i = 0; i < 600; i++) { x += v / 60; cam = seguir(cam, x, m, tempo, 1 / 60); } perto(x - cam, atras, 0.1, `a ${v} m/s, metros que a mola na posição fica para trás`); }
  // A pé: parada ela não se mexe, e a 6 m/s ela mostra um pouco mais do lado para onde o jogador corre.
  const pe = { x: 0, mola: { v: 0 } }, eu = { x: 0.5, vx: 0 }; for (let i = 0; i < 60; i++) acompanhar(pe, eu, 1 / 60); certo(pe.x === 0, 'a câmera andou com o jogador dentro da zona morta');
  for (const lado of [1, -1]) { eu.vx = 6 * lado; for (let i = 0; i < 180; i++) { eu.x += eu.vx / 60; acompanhar(pe, eu, 1 / 60); } perto((pe.x - eu.x) * lado, 0.45, 0.1, 'a pé, metros que a câmera vai à frente do jogador'); }
  // Carro parado: nada se mexe, desde o primeiro quadro. Muito acima da velocidade máxima, o recuo para na folga.
  const vaga = { x: 5, z: -2, ang: 1, vx: 0, vz: 0 }, cf = novaPerseguicao(vaga); perseguir(cf, vaga, 1 / 60); const onde = [cf.x, cf.y, cf.z]; for (let i = 0; i < 60; i++) perseguir(cf, vaga, 1 / 60);
  certo(cf.y === 2.2 && Math.hypot(cf.x - onde[0], cf.y - onde[1], cf.z - onde[2]) < 1e-9 && Math.abs(cf.recuo - 6) < 1e-9, 'a câmera se mexeu com o carro parado');
  const foguete = { ...vaga, vx: 200 }; for (let i = 0; i < 300; i++) perseguir(cf, foguete, 1 / 60); perto(cf.recuo, 7.5, 0.01, 'recuo a 200 m/s');
  // Batida: de 64 m/s a zero em um quadro. A mola do recuo traz a câmera de volta aos poucos, em vez de pular 1,5 m.
  let antes = cf.recuo, pulo = 0; for (let i = 0; i < 60; i++) { perseguir(cf, vaga, 1 / 60); const d = Math.hypot(cf.x - vaga.x, cf.z - vaga.z); pulo = Math.max(pulo, Math.abs(d - antes)); antes = d; }
  certo(pulo < 0.15, `na batida, a câmera pulou ${pulo.toFixed(2)} m em um quadro`); perto(antes, 6, 0.02, 'metros até o carro, 1 s depois da batida');
  // enquadrar() em uma câmera que segue a regra do three.js: o FOV só vale depois de updateProjectionMatrix().
  for (const [vx, vz, fov, y] of [[0, 0, 60], [0, 32, 66.36, 3], [-45.25, 45.25, 78, 3]]) {
    const pos = [], foco = [], camera = { fov: 0, valendo: 0, position: { set: (...p) => pos.push(...p) }, lookAt: (...p) => foco.push(...p), updateProjectionMatrix() { this.valendo = this.fov; } }, carro = { x: 5, y, z: -2, ang: 1, vx, vz }, c = novaPerseguicao(carro);
    perseguir(c, carro, 1 / 60); enquadrar(camera, c, carro); perto(camera.valendo, fov, 0.02, `FOV que vale a ${Math.hypot(vx, vz).toFixed(0)} m/s`);
    certo(`${pos}` === `${[c.x, c.y, c.z]}` && `${foco}` === `${[c.mira.x, y ?? 0, c.mira.z]}`, `enquadrar() não pôs a câmera em cam e a mira na altura do carro: ${pos} olhando para ${foco}`);
  }
  const curto = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // Corrida: arranca até 64 m/s (230 km/h), faz uma curva e freia. A distância até o carro fica na faixa pedida, de 6 a 7,5 m.
  const correr = (fps) => {
    const alvo = { x: 0, y: 3, z: 0, ang: 0, vx: 0, vz: 0 }, cam = novaPerseguicao(alvo), dt = 1 / fps; let min = 99, max = 0, atraso = 0, rumo = 0, mira, erroMira = 0, aFrente = 0, aos16;
    for (let i = 0; i < fps * 20; i++) {
      const t = i * dt, v = t < 8 ? t * 8 : t < 16 ? 64 : Math.max(0, 64 - (t - 16) * 20); if (t > 10 && t < 13) rumo += 1.4 * dt; // 1,4 rad/s: passa de 180° no meio da curva
      alvo.ang = curto(rumo); // de -180° a 180°, como as engines devolvem
      alvo.vx = Math.cos(alvo.ang) * v; alvo.vz = Math.sin(alvo.ang) * v; alvo.x += alvo.vx * dt; alvo.z += alvo.vz * dt;
      perseguir(cam, alvo, dt); const d = Math.hypot(alvo.x - cam.x, alvo.z - cam.z); min = Math.min(min, d); max = Math.max(max, d); atraso = Math.max(atraso, Math.abs(curto(alvo.ang - cam.ang)));
      if ((alvo.x - cam.x) * Math.cos(alvo.ang) + (alvo.z - cam.z) * Math.sin(alvo.ang) < 5) aFrente++; // 5 m: o carro sempre bem à frente dela
      if (i === fps * 2) aos16 = d; if (i === Math.round(fps * 14)) mira = cam.mira; if (i === Math.round(fps * 14.4)) erroMira = Math.hypot(alvo.x - mira.x, alvo.z - mira.z);
    }
    return { min, max, atraso, erroMira, aFrente, aos16, altura: cam.y - alvo.y };
  };
  for (const fps of [30, 60, 240]) {
    const r = correr(fps); certo(r.min > 5.99 && r.max < 7.51, `a câmera ficou para trás em alta velocidade: de ${r.min.toFixed(1)} a ${r.max.toFixed(1)} m do carro a ${fps} FPS`);
    certo(r.max > 7.45 && r.aos16 > 6.2 && r.aos16 < 6.4, `a câmera não recua conforme a velocidade: ${r.aos16.toFixed(2)} m a 16 m/s e ${r.max.toFixed(2)} m a 64 m/s`);
    certo(r.aFrente === 0, `a câmera não ficou atrás do carro em ${r.aFrente} quadros a ${fps} FPS`); perto(r.altura, 2.2, 1e-9, 'altura da câmera sobre o carro');
    certo(r.atraso > 0.2 && r.atraso < 0.5, `na curva, a câmera deveria abrir um pouco e não dar a volta ao cruzar 180°: ${r.atraso.toFixed(2)} rad`);
    certo(r.erroMira < 1, `a câmera não aponta para onde o carro vai estar: erro de ${r.erroMira.toFixed(1)} m`); // mira de 0,4 s antes, com o carro virado e em velocidade constante
  }
  const alvo = { x: 0, z: 0, ang: 0, vx: 0, vz: 0 }, cam = novaPerseguicao(alvo); for (let i = 0; i < 300; i++) { alvo.ang += 0.8 / 60; perseguir(cam, alvo, 1 / 60); }
  perto((alvo.ang - cam.ang) * 180 / Math.PI, 11.1, 0.2, 'graus que a câmera abre em curva de 0,8 rad/s');
  // Com o carro de vehicle-handling, a velocidade precisa ir para os eixos do mundo. 15 s de curva, de parado: até onde a mira erra a posição do carro 0,4 s depois.
  const falou = [], { log } = console; console.log = (...x) => falou.push(x);
  const carro = await import(new URL('../../vehicle-handling/scripts/carro.mjs', import.meta.url)).catch((e) => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; });
  console.log = log; certo(!falou.length, 'importar carro.mjs no jogo rodou o autoteste dele');
  if (carro) {
    const errar = (converter) => { const c = carro.novo(), cam = novaPerseguicao(c), miras = []; let pior = 0; for (let i = 0; i < 900; i++) { carro.passo(c, { gas: 0.4, freio: 0, direcao: 0.5, mao: false }); perseguir(cam, converter(c), 1 / 60); miras.push(cam.mira); if (i >= 24) pior = Math.max(pior, Math.hypot(c.x - miras[i - 24].x, c.z - miras[i - 24].z)); } return pior; };
    perto(errar(carro.noMundo), 0.82, 0.1, 'com noMundo, metros entre a mira e o carro'); perto(errar((c) => c), 12.9, 0.5, 'sem noMundo, metros entre a mira e o carro');
  } else console.log('sem vehicle-handling ao lado: a mira com aquele carro não foi conferida');
  if (falhas.length) { console.error([...new Set(falhas)].map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; }
  console.log(`ok: depois de 0,3 s, a 30 e 240 FPS: mola ${a.toFixed(2)} e ${b.toFixed(2)}; lerp por quadro ${ingenuo(30).toFixed(2)} e ${ingenuo(240).toFixed(2)}`);
}
const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv[1]?.endsWith('camera.mjs')) { // só quando este arquivo é o comando, e não quando o jogo o importa
  if (argv.includes('--teste')) testar(); else console.log('node camera.mjs --teste');
}
