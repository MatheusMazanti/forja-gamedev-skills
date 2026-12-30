// Enxerta código próprio nos materiais do three.js, sem perder luz, sombra e névoa.

/** vertice e fragmento: { nome do pedaço do three.js: código que entra logo depois dele }. Os nomes estão em three/src/renderers/shaders/ShaderChunk. */
export function enxertar(material, { uniforms = {}, vertice = {}, fragmento = {} }) {
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    for (const [nome, codigo] of Object.entries(vertice)) sh.vertexShader = sh.vertexShader.replace(`#include <${nome}>`, (pedaco) => `${pedaco}\n${codigo}`);
    for (const [nome, codigo] of Object.entries(fragmento)) sh.fragmentShader = sh.fragmentShader.replace(`#include <${nome}>`, (pedaco) => `${pedaco}\n${codigo}`);
  };
  material.customProgramCacheKey = () => JSON.stringify([vertice, fragmento]); // sem isto, dois materiais diferentes dividiriam o mesmo shader
  return material;
}
