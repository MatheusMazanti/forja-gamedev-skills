import { comRuido } from '../../procedural-noise/demo/demo.js'; // para provar que as duas técnicas convivem no mesmo material

// Montes de neve com o sol atrás. A luz que entra na neve volta azulada nas bordas finas e suaviza a sombra.
export const meta = { titulo: 'Subsurface scattering', legendaAntes: 'neve opaca', legendaDepois: 'com dispersão' };

// trecho: dispersao
// Aproximação barata: wrap lighting na sombra + transmissão contra a luz, limitada pela espessura.
export function dispersao(material, { cor, forca = 0.9, wrap = 0.5, nitidez = 3 }) {
  const anterior = material.onBeforeCompile, chave = `${material.customProgramCacheKey()} sss`;
  material.onBeforeCompile = (sh, renderer) => {
    anterior.call(material, sh, renderer); // mantém o que outra técnica já injetou neste material
    Object.assign(sh.uniforms, { sssCor: { value: cor }, sssForca: { value: forca }, sssWrap: { value: wrap }, sssNitidez: { value: nitidez } });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 sssCor; uniform float sssForca, sssWrap, sssNitidez;')
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      {
        vec3 L = directionalLights[0].direction, Lc = directionalLights[0].color;
        float ndl = dot(normal, L);
        float envolto = max(0., (ndl + sssWrap) / (1. + sssWrap)) - max(0., ndl); // luz que vaza para o lado escuro
        float contra = pow(clamp(dot(geometryViewDir, -normalize(L + normal * .35)), 0., 1.), sssNitidez); // o sol visto através
        float fino = pow(1. - clamp(dot(normal, geometryViewDir), 0., 1.), 1.5); // borda = espessura pequena
        // Multiplica pela cor do material (mapa, ruído): sem isso, as áreas escuras da textura também acendem.
        reflectedLight.directDiffuse += diffuseColor.rgb * Lc * sssCor * sssForca * (envolto * .35 + contra * fino) * RECIPROCAL_PI * 3.;
      }
      #endif`);
  };
  material.customProgramCacheKey = () => chave; // sem isto, outro material com ruído diferente receberia este shader
  material.needsUpdate = true;
}
// fim: dispersao

export function setup({ THREE, scene, camera, util }) {
  scene.background = new THREE.Color(0x8fa9cc);
  scene.add(new THREE.HemisphereLight(0x9db8e8, 0x55607a, 0.9));
  const sol = new THREE.DirectionalLight(0xffdcb0, 3);
  sol.position.set(1.5, 2.4, -6); // contraluz
  scene.add(sol);
  const neve = new THREE.MeshStandardMaterial({ color: 0xdfe6f0, roughness: 0.85 });
  const geo = new THREE.PlaneGeometry(16, 12, 160, 120), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / 16 + 0.5, v = p.getY(i) / 12 + 0.5;
    p.setZ(i, 2.1 * util.fbm(u, v, 6, 4, 4) ** 1.6 + 0.05 * util.ruido(u, v, 90));
  }
  geo.computeVertexNormals();
  const chao = new THREE.Mesh(geo, neve); chao.rotation.x = -Math.PI / 2;
  scene.add(chao);
  camera.position.set(0, 1.9, 5); camera.lookAt(0, 0.5, -1);
  return { neve, sol };
}

export function apply({ THREE }, { neve }) {
  // trecho: uso
  dispersao(neve, { cor: new THREE.Color(0.32, 0.62, 1), forca: 0.9, wrap: 0.5, nitidez: 3 });
  // fim: uso
}

const luz = (px, i) => 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];

// Luz média da neve (metade de baixo da tela) com o sol atrás da câmera, para comparar com a contraluz da captura.
function neveDeFrente({ renderer, width, height, render }, sol) {
  const gl = renderer.getContext(), media = () => {
    const px = new Uint8Array(width * (height >> 1) * 4); let s = 0;
    gl.readPixels(0, 0, width, height >> 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let i = 0; i < px.length; i += 4) s += luz(px, i);
    return s / (px.length / 4) / 255;
  };
  const contraluz = media(); sol.position.z *= -1; render();
  const frente = media(); sol.position.z *= -1; render();
  return { contraluz, frente };
}

// Estúdio separado: uma peça com o sol atrás, em luz linear (o alvo não converte para sRGB).
function estudio({ THREE, renderer }) {
  const n = 64, alvo = new THREE.WebGLRenderTarget(n, n), cena = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 4), sol = new THREE.DirectionalLight(0xffffff, 3);
  const esfera = new THREE.SphereGeometry(0.95, 48, 32), plano = new THREE.PlaneGeometry(2, 2), peca = new THREE.Mesh(esfera);
  camera.position.z = 2; sol.position.set(0, 1, -0.5); cena.add(sol, peca, new THREE.AmbientLight(0xffffff, 0.3));
  const foto = (material, geometria = esfera) => {
    peca.material = material; peca.geometry = geometria;
    renderer.setRenderTarget(alvo); renderer.render(cena, camera); renderer.setRenderTarget(null);
    const px = new Uint8Array(n * n * 4); renderer.readRenderTargetPixels(alvo, 0, 0, n, n, px); return px;
  };
  const regiao = (px, dentro, medir = luz) => { let s = 0, q = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (dentro((x + 0.5) / n * 2 - 1, (y + 0.5) / n * 2 - 1)) { s += medir(px, (y * n + x) * 4); q++; } return s / q; };
  const muda = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
  return { foto, regiao, muda, plano, sol, fim: () => [alvo, esfera, plano].forEach((x) => x.dispose()) };
}

export function measure(ctx, { neve, sol }) {
  const { THREE } = ctx, m = neveDeFrente(ctx, sol), e = estudio(ctx), usados = [];
  const novo = (...tecnicas) => { const x = new THREE.MeshStandardMaterial({ color: 0xdfe6f0, roughness: 0.85 }); for (const f of tecnicas) f(x); usados.push(x); return x; };
  const sss = (x) => dispersao(x, { cor: new THREE.Color(0.32, 0.62, 1) }), forte = (x) => dispersao(x, { cor: new THREE.Color(1, 1, 1), forca: 4 });
  const grosso = (x) => comRuido(x, 'diffuseColor.rgb *= .3 + .7 * ruido(vMundo.xy * 5.);'), fino = (x) => comRuido(x, 'diffuseColor.rgb *= .3 + .7 * ruido(vMundo.xy * 20.);');
  // Borda e centro da esfera de neve na contraluz: quanto o material da cena ganha sobre a neve opaca.
  const opaca = e.foto(novo()), daCena = e.foto(neve), borda = (x, y) => Math.hypot(x, y) > 0.75 && Math.hypot(x, y) < 0.92, centro = (x, y) => Math.hypot(x, y) < 0.4;
  m.ganhoBorda = e.regiao(daCena, borda) - e.regiao(opaca, borda); m.ganhoCentro = e.regiao(daCena, centro) - e.regiao(opaca, centro);
  // Esfera branca com o sol exatamente atrás: o miolo, que é grosso, não pode acender. Na borda, o ganho de cada canal segue a cor da dispersão. Com força baixa, para nenhum canal estourar.
  const branca = (x) => x.color.set(0xffffff), deLado = e.sol.position.clone(); e.sol.position.set(0, 0, -1);
  const semLuz = e.foto(novo(branca)), comLuz = e.foto(novo(branca, (x) => dispersao(x, { cor: new THREE.Color(0.32, 0.62, 1), forca: 0.3 }))), atravessa = (onde, canal) => [comLuz, semLuz].map((px) => e.regiao(px, onde, (p, i) => p[i + canal])).reduce((a, b) => a - b);
  e.sol.position.copy(deLado);
  m.bordaPorCanal = [0, 1, 2].map((c) => atravessa(borda, c)); m.miolo = atravessa((x, y) => Math.hypot(x, y) < 0.2, 2);
  // Ruído e dispersão no mesmo material, nas duas ordens: cada um precisa mudar a imagem que o outro faz sozinho.
  const soRuido = e.foto(novo(grosso)), soSss = e.foto(novo(sss)), ruidoSss = e.foto(novo(grosso, sss)), sssRuido = e.foto(novo(sss, grosso));
  m.ruidoAntes = Math.min(e.muda(ruidoSss, soSss), e.muda(ruidoSss, soRuido)); m.sssAntes = Math.min(e.muda(sssRuido, soSss), e.muda(sssRuido, soRuido));
  m.outroRuido = e.muda(e.foto(novo(fino, sss)), ruidoSss);
  // Plano com um mapa metade escuro (0,2), metade branco: o ganho da dispersão tem de cair na mesma proporção.
  const mapa = new THREE.DataTexture(new Uint8Array([51, 51, 51, 255, 255, 255, 255, 255]), 2, 1); mapa.needsUpdate = true; // linear: 51/255 = 0,2
  const comMapa = (x) => { x.color.set(0xffffff); x.map = mapa; }, sem = e.foto(novo(comMapa), e.plano), com = e.foto(novo(comMapa, forte), e.plano);
  const ganho = (lado) => e.regiao(com, (x) => x * lado > 0.6) - e.regiao(sem, (x) => x * lado > 0.6);
  m.escuroSobreClaro = ganho(-1) / ganho(1);
  for (const x of [...usados, mapa]) x.dispose(); e.fim();
  ctx.render(); // a neve volta a ter o shader da cena principal, como em um jogo que já está rodando
  return m;
}

export function check({ antes, depois, dif }) {
  const contra = depois.contraluz - antes.contraluz, frente = depois.frente - antes.frente, n = (x) => x.toFixed(1);
  return [
    { nome: 'o lado escuro clareou', ok: depois.luzMedia > antes.luzMedia * 1.03 && dif.fracMudou > 0.3, detalhe: `luz média ${antes.luzMedia.toFixed(3)} → ${depois.luzMedia.toFixed(3)}` },
    { nome: 'o ganho vem da contraluz, não de mais luz ambiente', ok: contra > 2.5 * frente, detalhe: `neve +${n(contra * 100)}% com o sol atrás dela, +${n(frente * 100)}% com o sol de frente` },
    { nome: 'a borda fina acende mais que o miolo', ok: depois.ganhoBorda > 1.5 * depois.ganhoCentro && depois.ganhoBorda > 5, detalhe: `esfera: borda +${n(depois.ganhoBorda)}, centro +${n(depois.ganhoCentro)} de 255` },
    { nome: 'com o sol bem atrás, só a parte fina deixa a luz passar', ok: depois.bordaPorCanal[2] > 30 && depois.miolo < 0.1 * depois.bordaPorCanal[2], detalhe: `azul: borda +${n(depois.bordaPorCanal[2])}, miolo +${n(depois.miolo)} de 255` },
    { nome: 'a luz que atravessa tem a cor da dispersão', ok: [0.32, 0.62].every((c, k) => Math.abs(depois.bordaPorCanal[k] / depois.bordaPorCanal[2] - c) < 0.05), detalhe: `ganho em vermelho, verde e azul: ${depois.bordaPorCanal.map((c) => (c / depois.bordaPorCanal[2]).toFixed(2)).join(', ')}` },
    { nome: 'menos de 1% dos pixels estoura', ok: depois.fracEstourada < 0.01, detalhe: `${(depois.fracEstourada * 100).toFixed(1)}% estourado` },
    { nome: 'ruído aplicado antes sobrevive à dispersão', ok: depois.ruidoAntes > 1, detalhe: `cada técnica muda ${n(depois.ruidoAntes)} de 255 ou mais sobre a outra` },
    { nome: 'dispersão aplicada antes sobrevive ao ruído', ok: depois.sssAntes > 1, detalhe: `cada técnica muda ${n(depois.sssAntes)} de 255 ou mais sobre a outra` },
    { nome: 'dois ruídos com a mesma dispersão não dividem o shader', ok: depois.outroRuido > 1, detalhe: `diferença de ${n(depois.outroRuido)} de 255` },
    { nome: 'a parte escura do mapa não acende como a clara', ok: Math.abs(depois.escuroSobreClaro - 0.2) < 0.05, detalhe: `mapa com 0.20 de claridade ganha ${depois.escuroSobreClaro.toFixed(2)} do que ganha o branco` },
  ];
}
