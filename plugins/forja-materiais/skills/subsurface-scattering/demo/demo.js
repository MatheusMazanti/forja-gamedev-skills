// Montes de neve com o sol atrás. A luz que entra na neve volta azulada nas bordas finas e suaviza a sombra.
export const meta = { titulo: 'Subsurface scattering', legendaAntes: 'neve opaca', legendaDepois: 'com dispersão' };

// Aproximação barata: wrap lighting na sombra + transmissão contra a luz, limitada pela espessura.
export function dispersao(material, { cor, forca = 0.9, wrap = 0.5, nitidez = 3 }) {
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { sssCor: { value: cor }, sssForca: { value: forca }, sssWrap: { value: wrap }, sssNitidez: { value: nitidez } });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 sssCor; uniform float sssForca, sssWrap, sssNitidez;')
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      {
        vec3 L = directionalLights[0].direction, Lc = directionalLights[0].color;
        float ndl = dot(normal, L);
        float envolto = max(0., (ndl + sssWrap) / (1. + sssWrap)) - max(0., ndl);          // luz que vaza para o lado escuro
        float contra = pow(clamp(dot(geometryViewDir, -normalize(L + normal * .35)), 0., 1.), sssNitidez); // sol visto através
        float fino = pow(1. - clamp(dot(normal, geometryViewDir), 0., 1.), 1.5);             // borda = espessura pequena
        reflectedLight.directDiffuse += Lc * sssCor * sssForca * (envolto * .35 + contra * fino) * RECIPROCAL_PI * 3.;
      }
      #endif`);
  };
  material.customProgramCacheKey = () => 'sss';
  material.needsUpdate = true;
}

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
  return { neve };
}

export function apply({ THREE }, { neve }) {
  dispersao(neve, { cor: new THREE.Color(0.32, 0.62, 1), forca: 0.7, wrap: 0.5, nitidez: 3 });
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'o lado escuro clareou', ok: depois.luzMedia > antes.luzMedia * 1.03 && dif.fracMudou > 0.3, detalhe: `luz média ${antes.luzMedia.toFixed(3)} → ${depois.luzMedia.toFixed(3)}` },
    { nome: 'não estourou o branco', ok: depois.fracEstourada < 0.05, detalhe: `${(depois.fracEstourada * 100).toFixed(1)}% estourado` },
  ];
}
