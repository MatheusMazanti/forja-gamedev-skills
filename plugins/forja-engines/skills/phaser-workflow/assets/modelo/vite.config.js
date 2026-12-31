import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // o jogo abre dentro de subpasta, como nos portais
  appType: 'mpa', // arquivo que falta vira 404. No padrão, o Vite devolve o index.html com 200, e o Phaser não acusa
  build: { chunkSizeWarningLimit: 1700 }, // só o Phaser já passa de 1,5 MB
});
