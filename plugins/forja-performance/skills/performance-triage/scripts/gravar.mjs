#!/usr/bin/env node
// Grava os tempos de quadro de um jogo em three.js e baixa um arquivo que o quadros.py lê.
// No jogo, copie as duas funções. Uso aqui: node gravar.mjs --teste

// trecho: gravar
/** Grava o tempo de cada quadro por alguns segundos. jogo(t) é o seu laço: atualiza e desenha. */
export function gravarTempos(renderer, jogo, segundos = 30) {
  return new Promise((pronto) => {
    const tempos = []; let inicio, antes;
    renderer.setAnimationLoop((t) => {
      jogo(t);
      const agora = performance.now();
      if (antes === undefined) inicio = agora; // o primeiro quadro só marca a largada: o tempo dele teria a carga dentro
      else tempos.push(agora - antes);
      antes = agora;
      if (agora - inicio < segundos * 1000) return;
      renderer.setAnimationLoop(jogo);
      pronto(tempos);
    });
  });
}

export function baixar(tempos, nome = 'tempos.csv') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([tempos.map((ms) => ms.toFixed(2)).join('\n')]));
  a.download = nome;
  a.click();
}
// fim: gravar

async function testar() {
  const exigir = (ok, caso) => { if (!ok) throw new Error(caso); };
  // O relógio é do teste: cada passo custa o que ele manda, em qualquer máquina.
  let hora = 1000, laco = null, quadros = 0, tempos; const { now } = performance; performance.now = () => hora;
  // Faz o papel do WebGLRenderer: chama o laço que estiver ligado a cada 5 ms, mas demora 150 ms para o primeiro quadro, como um jogo que carrega.
  const renderer = { setAnimationLoop: (f) => { laco = f; } }, quadro = () => { laco(hora); hora += 5; };
  const jogo = () => { quadros++; hora += quadros % 10 === 0 ? 25 : 1; }; // um quadro lento a cada dez
  gravarTempos(renderer, jogo, 0.6).then((t) => { tempos = t; }); hora += 150;
  for (let i = 0; i < 999 && !tempos; i++) { quadro(); await null; }
  exigir(tempos, 'a gravação não acabou'); const total = hora - 1000, soma = tempos.reduce((s, x) => s + x, 0), lentos = tempos.filter((x) => x > 24).length;
  exigir(soma >= 600 && soma < total - 140, `a carga antes do primeiro quadro fica fora: ${soma.toFixed(0)} ms gravados em ${total.toFixed(0)} ms`);
  exigir(tempos.length === quadros - 1 && lentos >= Math.floor(quadros / 10), `um tempo por quadro, com os lentos: ${tempos.length} tempos, ${quadros} quadros, ${lentos} lentos`);
  for (let i = 0; i < 5; i++) quadro();
  performance.now = now;
  exigir(laco === jogo && quadros > tempos.length + 1, 'no fim, o jogo continua rodando sem a gravação');

  let clicou, conteudo; const { createObjectURL } = URL; // o navegador: guarda o arquivo no lugar de baixar
  URL.createObjectURL = (blob) => { conteudo = blob; return 'blob:'; }; globalThis.document = { createElement: () => ({ click() { clicou = this.download; } }) };
  baixar([16.6667, 33.3333]); URL.createObjectURL = createObjectURL;
  exigir(clicou === 'tempos.csv' && await conteudo.text() === '16.67\n33.33', 'baixa um tempo por linha, como o quadros.py espera');
  console.log(`ok: ${tempos.length} quadros gravados, ${lentos} lentos`);
}

const argv = globalThis.process?.argv ?? []; // no navegador não existe process
if (argv.includes('--teste')) await testar();
else if (argv[1]?.endsWith('gravar.mjs')) console.log('node gravar.mjs --teste   (no jogo, copie gravarTempos e baixar)');
