import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // o jogo abre dentro de subpasta, como nos portais
  appType: 'mpa', // arquivo que falta vira 404. No padrão, o Vite devolve o index.html com 200
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules.three/ }] } } }, // o three.js em um arquivo só dele: quem já jogou não baixa de novo
  },
});
