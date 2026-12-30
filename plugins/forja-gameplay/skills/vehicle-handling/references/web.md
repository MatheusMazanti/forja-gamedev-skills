# Vehicle handling no navegador

**Prova:** executado no Chromium, por `scripts/volante.mjs --teste`, que dirige a página de `assets/laco.mjs` com tecla e dedo de verdade, e em Node. O controle do teste é um objeto no formato que a página lê, porque o protocolo de teste do Chromium não simula um.

Leve `carro.mjs`, `batida.mjs`, `pista.mjs` e `volante.mjs`, de `scripts/`, e `entrada.mjs`, de `input-handling`. Nenhum deles usa biblioteca. Na mesma pasta, os `import` do laço viram `./carro.mjs`, `./entrada.mjs` e assim por diante.

## O laço inteiro (testado em `scripts/volante.mjs`)

Com um rival, muro e volta. `EXEMPLO` é a pista de teste, uma lista de pontos: troque pela sua. `faisca`, `abrirPausa` e `desenhar` são do seu jogo:

```js assets/laco.mjs#laco
import { Entrada } from '../../input-handling/scripts/entrada.mjs';
import { DIRIGIR, TELA_DE_VOLANTE, Volante } from '../scripts/volante.mjs';
import { PADRAO, passo, comandar, deriva, noMundo } from '../scripts/carro.mjs';
import { EXEMPLO, preparar, largar, avancar, parede, noPiso, pilotar, desencalhar } from '../scripts/pista.mjs';
import { baterNoMuro, baterCarros } from '../scripts/batida.mjs';

let pausado = false;
document.body.insertAdjacentHTML('beforeend', TELA_DE_VOLANTE);
const area = document.getElementById('toque'), entrada = new Entrada(7, { acoes: DIRIGIR }).ligar(window).ligarToque(area), volante = new Volante(entrada).ligarToque(area);
const pista = preparar(EXEMPLO), carro = largar(pista, 0, -2.5), rival = largar(pista, 10, 2.5), DT = 1 / 60;
let sobra = 0, antes = performance.now();

function andar(c, comandos) {                                 // o mesmo caminho para gente e para o rival
  const p = noPiso(pista, c.i, PADRAO);                       // a aderência do piso onde ele está
  passo(c, comandar(c, comandos, p), p, DT);
  faisca(baterNoMuro(c, parede(pista, c)));                   // 2,5 m além do asfalto
  avancar(pista, c);                                          // c.andou ÷ pista.total é a volta, e serve para a colocação
}
function quadro(agora) {
  const dt = Math.min(0.1, (agora - antes) / 1000); antes = agora;
  entrada.lerControle();
  if (entrada.consumir('pausar')) abrirPausa();               // Esc, Start, foco perdido e controle desligado
  const comandos = volante.ler(dt);                           // por quadro, e não por passo: é gente
  if (!pausado) for (sobra += dt; sobra >= DT; sobra -= DT) {
    andar(carro, comandos);
    andar(rival, pilotar(rival, pista, noPiso(pista, rival.i, PADRAO), { habilidade: 0.9 }));
    desencalhar(rival, pista, DT);                            // de frente para o muro, ele não sabe dar ré
    faisca(baterCarros(carro, rival));                        // depois que todos andaram, um par de cada vez
    entrada.fimDoPasso();
  }
  desenhar(carro, rival, noMundo(carro), Math.abs(deriva(carro)) > 15); // a câmera quer a velocidade nos eixos do mundo; pneu e fumaça, a derrapagem
  requestAnimationFrame(quadro);
}
requestAnimationFrame(quadro);
```

Para o desenho não tremer em tela de 144 Hz, interpole a posição entre dois passos, como em `fixed-timestep`. Largada: 3 s de contagem sem chamar `andar` nem `desencalhar`, e com `volante.ler(dt)` já valendo.

**O modelo no three.js:** `ang` cresce para a direita, e `rotation.y`, para a esquerda. Com o sinal errado, o carro anda certo e aponta para o lado contrário da curva. Modelo de frente para +Z, como manda o glTF: `modelo.rotation.y = Math.PI / 2 - carro.ang`. De frente para +X: `-carro.ang`. As rodas da frente: `roda.rotation.y = -carro.esterco`.

**A câmera,** com `camera-systems`, por quadro: `perseguir(cam, noMundo(carro), dt)`, `paraDentro(pista, cam, carro.i)` e `enquadrar(camera, cam, noMundo(carro))`.

## Direção: tecla, analógico e dedo (testado em `scripts/volante.mjs`)

`Entrada` já cuida de tecla presa ao perder o foco, menu aberto e segundo dedo. O `Volante` fica por cima e resolve o que é de dirigir:

```js scripts/volante.mjs#volante
/** Para new Entrada(7, { acoes: DIRIGIR }). Os gatilhos ficam de fora: valem de 0 a 1, e quem os lê é o Volante. */
export const DIRIGIR = {
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'freio', KeyS: 'freio', ArrowLeft: 'esquerda', KeyA: 'esquerda', ArrowRight: 'direita', KeyD: 'direita', Space: 'mao', ShiftLeft: 'mao',
  Pad14: 'esquerda', Pad15: 'direita', Pad0: 'mao', Pad5: 'mao', Escape: 'pausar', KeyP: 'pausar', Pad9: 'pausar',
};
/** Metade esquerda é o volante; à direita, freio e freio de mão. O gás é sozinho: sobra um polegar para derrapar. */
export const TELA_DE_VOLANTE = `<style>
  #toque { position: fixed; inset: 0; display: none; grid-template-columns: 2fr 1fr 1fr; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  @media (any-pointer: coarse) { #toque { display: grid; } }
  #toque b { display: grid; place-content: end center; padding-bottom: max(24px, env(safe-area-inset-bottom)); font: 20px system-ui, sans-serif; color: rgb(255 255 255 / 0.6); }
</style>
<div id="toque"><b data-acao="mover">volante</b><b data-acao="freio">freio</b><b data-acao="mao">derrapar</b></div>`;

/** Menos resposta perto do centro, a mesma no fim: corrige a reta sem perder a curva fechada. */
export const curva = (v, expoente) => Math.sign(v) * Math.abs(v) ** expoente;

export class Volante {
  /** ida e volta: quanto o volante anda por segundo quando a tecla aperta e quando solta. curso: pixels do centro ao fim no toque. */
  constructor(entrada, { ida = 4.2, volta = 8, curso = 58 } = {}) { Object.assign(this, { entrada, ida, volta, curso, tecla: 0, dedo: 0 }); }
  /** A mesma área de entrada.ligarToque(), e depois dela. */
  ligarToque(area) {
    area.addEventListener('pointerdown', (e) => { if (this.entrada.alavanca.dedo === `dedo${e.pointerId}`) this.dedo = 0; }); // o centro é onde o dedo encostou
    area.addEventListener('pointermove', (e) => {
      const { alavanca } = this.entrada; if (alavanca.dedo !== `dedo${e.pointerId}`) return;
      const x = (e.clientX - alavanca.x) / this.curso; this.dedo = limitar(x, 1);
      if (Math.abs(x) > 1) alavanca.x = e.clientX - Math.sign(x) * this.curso; // passou do fim: o centro vem junto, e voltar responde na hora
    });
    return this;
  }
  /** Uma vez por quadro, depois de entrada.lerControle(). O resultado vai para comandar(), de carro.mjs. */
  ler(dt) {
    const e = this.entrada, quer = Number(e.segura('direita')) - Number(e.segura('esquerda'));
    this.tecla += limitar(quer - this.tecla, (quer && quer * this.tecla >= 0 ? this.ida : this.volta) * dt);
    const comDedo = e.livre() && e.seguradas.has(e.alavanca.dedo), toque = e.aparelho === 'toque', gatilho = (n) => (e.livre() ? puxado(n) : 0);
    const freio = Math.max(Number(e.segura('freio')), gatilho(6)), gas = Math.max(Number(e.segura('gas')), gatilho(7), Number(toque && e.livre() && !freio));
    const direcao = comDedo ? curva(this.dedo, 1.3) : this.tecla || (e.livre() ? curva(e.vetor[0], 1.4) : 0);
    return { gas, freio, direcao, mao: e.segura('mao') };
  }
}
/** Um gatilho do controle, de 0 a 1: 6 é o esquerdo, e 7, o direito. */
function puxado(n) {
  let todos = [];
  try { todos = [...navigator.getGamepads()]; } catch { /* iframe sem allow="gamepad": segue sem controle */ }
  return Math.max(0, ...todos.filter((g) => g?.mapping === 'standard').map((g) => g.buttons[n].value));
}
```

- **Tecla:** o volante enche em 0,24 s e volta em 0,13 s. Um toque de 0,1 s a 150 km/h vira o carro 1,3°; sem a rampa, 2,2°.
- **Analógico:** expoente 1,4 depois da zona morta. Meio curso vira 38% do volante.
- **Dedo:** o centro nasce onde ele encosta, com 58 px até o fim. Quem passa do fim leva o centro junto: sem isso, para desvirar é preciso voltar o caminho todo.
- **Gás no toque é sozinho,** menos freando. Sobra o polegar direito para derrapar.
- **`mover`** é o nome que a `Entrada` dá à área do analógico. Com outro nome, o dedo do volante que escorregar para cima do freio freia.

## Só no navegador

- **`<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`** no `<head>`, senão os 58 px não são 58 px.
- **Gatilho lido como botão** é tudo ou nada. O valor de 0 a 1 está em `buttons[7].value` (direito) e `buttons[6].value` (esquerdo).
