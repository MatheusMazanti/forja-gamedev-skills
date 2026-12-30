# Performance triage na web

**Prova:** executado em Node, em `scripts/gravar.mjs --teste`: um tempo por quadro, com os lentos; a carga antes do primeiro quadro fica fora; no fim, o jogo continua rodando sem a gravação; e o arquivo baixado é o que `quadros.py` lê.

O código usa só `renderer.setAnimationLoop`, do three.js.

## Gravar (testado em `scripts/gravar.mjs`)

Copie as duas funções para o jogo e rode no aparelho alvo, em build de produção. Elas vêm de [scripts/gravar.mjs](../scripts/gravar.mjs):

```js scripts/gravar.mjs#gravar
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
```

Troque `renderer.setAnimationLoop(jogo)` por `gravarTempos(renderer, jogo).then((tempos) => baixar(tempos))`. O navegador baixa `tempos.csv` depois de 30 s, e o jogo continua. Anote também `renderer.info.render` e `renderer.info.memory`. Depois:

```bash
python3 scripts/quadros.py tempos.csv --alvo 60
```

## Conferir

O arquivo tem um tempo por linha, e a soma dá os 30 s da gravação. A mediana perto de 16,7 ms em uma tela de 60 Hz é o VSync: ela não diz quanto sobra.
