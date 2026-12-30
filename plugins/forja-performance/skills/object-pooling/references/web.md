# Object pooling na web

**Prova:** executado em Node, em `scripts/piscina.mjs --teste`: tudo criado no carregamento, objeto que volta limpo, devolução em dobro recusada, pico e faltas contados, 5.000 faíscas com 300 objetos, e a importação onde não existe `process`, como no navegador.

A classe não depende de biblioteca: serve para Canvas, Phaser, PixiJS e three.js.

## A classe e o medidor (testados em `scripts/piscina.mjs`)

[scripts/piscina.mjs](../scripts/piscina.mjs) traz a classe `Piscina`, com proteção contra devolução dupla e contagem de pico e faltas, e um medidor:

```bash
node scripts/piscina.mjs --medir
```

Medido aqui (Node 22, 400 objetos por quadro, 3 mil quadros): sem piscina, 36 coletas e 58 ms no total; com piscina, 4 coletas e 14 ms. O pior quadro isolado **não** melhorou nesse teste, porque objetos pequenos em JavaScript são baratos. O ganho grande vem de objetos caros: malhas, corpos de física, nós de cena e prefabs.

```js scripts/piscina.mjs#uso
const faiscas = new Piscina(
  () => ({ x: 0, y: 0, vx: 0, vy: 0, vida: 0, alvo: null }),       // criar
  (f) => { f.x = f.y = f.vx = f.vy = f.vida = 0; f.alvo = null; }, // limpar tudo
  300);
const f = faiscas.pegar();
// ...quando a vida acaba:
faiscas.devolver(f); // depois disto, ninguém mais pode guardar referência a f
```

## Conferir

`node scripts/piscina.mjs --teste` passa. Rode de novo se mexer na classe. No jogo, `faiscas.faltas` fica em zero.
