// Mesma estrada e mesmo morro: de cor chapada para ruído em várias escalas, calculado no shader em coordenadas de mundo.
export const meta = { titulo: 'Procedural noise', legendaAntes: 'cor chapada', legendaDepois: 'ruído em 3 escalas' };

export const GLSL_RUIDO = /* glsl */`
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; mat2 r = mat2(.8,.6,-.6,.8);
  for (int i = 0; i < 5; i++) { s += a * ruido(p); p = r * p * 2.03 + 17.; a *= .5; } return s; }
`;

// Injeta a variação no MeshStandardMaterial sem perder luz, sombra e névoa.
export function comRuido(material, corpoGLSL) {
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundo = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vMundo;\n${GLSL_RUIDO}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${corpoGLSL}`);
  };
  material.customProgramCacheKey = () => corpoGLSL; // sem isto, dois materiais diferentes dividem o mesmo shader
  material.needsUpdate = true;
}

export function setup({ THREE, scene, camera }) {
  scene.background = new THREE.Color(0xa9cbe6);
  scene.fog = new THREE.Fog(0xa9cbe6, 20, 70);
  scene.add(new THREE.HemisphereLight(0xdcecff, 0x6b6353, 1.6));
  const sol = new THREE.DirectionalLight(0xfff0d8, 2.4);
  sol.position.set(6, 9, 4);
  scene.add(sol);
  const estrada = new THREE.Mesh(new THREE.PlaneGeometry(9, 90), new THREE.MeshStandardMaterial({ color: 0x77787a, roughness: 0.9 }));
  estrada.rotation.x = -Math.PI / 2; estrada.position.z = -30;
  const geo = new THREE.PlaneGeometry(70, 90, 70, 45);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), d = Math.max(0, Math.abs(x) - 4.6);
    p.setZ(i, -0.05 + d * d * 0.035 + Math.sin(p.getY(i) * 0.35 + x) * Math.min(1, d) * 0.35);
  }
  geo.computeVertexNormals();
  const morro = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x6d8f4a, roughness: 1 }));
  morro.rotation.x = -Math.PI / 2; morro.position.z = -30;
  scene.add(estrada, morro);
  camera.position.set(0.8, 1.9, 7);
  camera.lookAt(0, 0.9, -8);
  return { estrada, morro };
}

export function apply(ctx, { estrada, morro }) {
  comRuido(estrada.material, /* glsl */`
    vec2 p = vMundo.xz;
    float macro = fbm(p * .18);                                  // manchas de 5 m
    float medio = fbm(p * 1.3 + 40.);                            // remendos de 70 cm
    float grao  = ruido(p * 70.) * .6 + ruido(p * 31.) * .4;     // brita
    float trilha = smoothstep(.9, .2, abs(abs(p.x) - 1.7));      // desgaste onde o pneu passa
    diffuseColor.rgb *= .1 + .85 * macro + .55 * medio + .5 * (grao - .5) - .2 * trilha;`);
  comRuido(morro.material, /* glsl */`
    vec2 p = vMundo.xz;
    vec2 torcido = p + 3. * vec2(fbm(p * .15), fbm(p * .15 + 9.)); // domain warping quebra o ar de "bolha"
    float terra = smoothstep(.42, .62, fbm(torcido * .22));
    vec3 grama = mix(vec3(.05,.11,.02), vec3(.24,.30,.08), fbm(p * 1.7));
    diffuseColor.rgb = mix(grama, vec3(.26,.17,.10), terra) * (.75 + .5 * ruido(p * 24.));`);
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'a superfície deixou de ser chapada', ok: depois.luzDesvio > antes.luzDesvio * 1.08 && dif.fracMudou > 0.35, detalhe: `desvio de luz ${antes.luzDesvio.toFixed(3)} → ${depois.luzDesvio.toFixed(3)}` },
    { nome: 'nenhuma textura foi carregada', ok: depois.texturas === antes.texturas, detalhe: `${depois.texturas} texturas` },
    { nome: 'malha e chamadas iguais', ok: antes.triangulos === depois.triangulos && antes.chamadas === depois.chamadas, detalhe: `${depois.chamadas} chamadas` },
  ];
}
