// base relativa: o jogo abre em qualquer subpasta. O three.js vai em um arquivo só, que o navegador guarda entre uma versão e outra.
export default { base: './', build: { target: 'es2022', chunkSizeWarningLimit: 900, rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules.three/ }] } } } } };
