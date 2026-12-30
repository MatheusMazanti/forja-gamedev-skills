// O nome do jogo, desenhado traço por traço: seis letras feitas de reta e arco, na grossura de um letreiro de néon. Serve ao pórtico (canvas) e ao título (SVG).
export const LETRAS = { // caixa de 0 a 1 de altura, com a largura de cada letra no fim
  L: ['M.08 .08V.92H.52', 0.6], U: ['M.08 .08V.62A.27 .27 0 0 0 .62 .62V.08', 0.7],
    S: ['M.55 .2A.26 .2 0 0 0 .3 .08A.21 .21 0 0 0 .3 .5A.21 .21 0 0 1 .3 .92A.26 .2 0 0 1 .05 .8', 0.6],
  C: ['M.62 .24A.32 .42 0 1 0 .62 .76', 0.7], O: ['M.39 .08A.31 .42 0 1 0 .39 .92A.31 .42 0 1 0 .39 .08', 0.78], F: ['M.54 .08H.08V.92M.08 .5H.46', 0.6],
    '-': ['M.08 .5H.34', 0.42],
};
const NOME = 'LUSCO-FUSCO', VAO = 0.16, largura = [...NOME].reduce((t, l) => t + LETRAS[l][1] + VAO, -VAO);

/** Pinta o nome centrado em (0, 0). cores: um traço por cor, do mais largo ao mais fino. */
export function LETREIRO(g, alto, cores) {
  let x = -(largura * alto) / 2; g.lineCap = g.lineJoin = 'round';
  for (const l of NOME) { g.save(); g.translate(x, -alto / 2); g.scale(alto, alto);
    cores.forEach((c, i) => { g.strokeStyle = c; g.lineWidth = 0.13 - i * 0.045; g.stroke(new Path2D(LETRAS[l][0])); }); g.restore(); x += (LETRAS[l][1] + VAO) * alto; }
}
export function nomeEmSvg() {
  let x = 0; const letras = [...NOME].map((l) => { const d = LETRAS[l][0],
      g = `<g transform="translate(${x.toFixed(2)} 0)">${['a', 'b', 'c'].map((c) => `<path class="${c}" d="${d}"/>`).join('')}</g>`; x += LETRAS[l][1] + VAO; return g;
      }).join('');
  return `<svg class="nome" viewBox="-.12 -.12 ${(largura + 0.24).toFixed(2)} 1.24" role="img" aria-label="Lusco-Fusco">${letras}</svg>`;
}
