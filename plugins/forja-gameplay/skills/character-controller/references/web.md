# Character controller na web

**Prova:** executado em Node, em `scripts/plataforma.mjs --teste`: altura, tempos, borda, memória do botão e colisão a 30, 60, 144 e 240 Hz.

O controlador não depende de biblioteca: serve para Canvas, Phaser, PixiJS e three.js com câmera de lado. `y` cresce para baixo. Copie [scripts/plataforma.mjs](../scripts/plataforma.mjs) para o projeto, ou leve só os dois blocos.

## O personagem

```js scripts/plataforma.mjs#personagem
export const AJUSTES = {
  velocidade: 220,    // px/s
  ateMaxima: 0.10,    // s, de parado à máxima
  ateParar: 0.08,     // s
  paraVirar: 0.08,    // s, da máxima de um lado à do outro
  altura: 72,         // px do pulo
  ateTopo: 0.36,      // s
  queda: 0.28,        // s: menor que a subida
  alturaMinima: 22,   // px, soltando o botão cedo
  borda: 0.10,        // s em que ainda dá para pular depois de sair do chão
  memoria: 0.12,      // s em que o botão apertado cedo continua valendo
  quedaMaxima: 720,   // px/s
};
export const novoPersonagem = (x = 0, y = 0) => ({ x, y, vx: 0, vy: 0, noChao: false, virando: false, pulando: false, tBorda: 0, tBotao: 0 });

const rumoA = (v, alvo, max) => v < alvo ? Math.min(v + max, alvo) : Math.max(v - max, alvo);

/** Um passo fixo. entrada: { direcao: -1 a 1, apertou, segura }. mover(p, dx, dy) desloca, trata a colisão e devolve { chao, teto }. */
export function passo(p, entrada, dt, mover, a = AJUSTES) {
  const alvo = entrada.direcao * a.velocidade;
  if (entrada.direcao * p.vx < 0) p.virando = true; // vale até a máxima do outro lado, e não só até o zero
  else if (!entrada.direcao || p.vx === alvo) p.virando = false;
  const tempo = !entrada.direcao ? a.ateParar : p.virando ? a.paraVirar / 2 : a.ateMaxima;
  p.vx = rumoA(p.vx, alvo, a.velocidade / tempo * dt);

  const gSobe = 2 * a.altura / a.ateTopo ** 2, gDesce = 2 * a.altura / a.queda ** 2;
  p.tBorda = p.noChao ? a.borda : p.tBorda - dt;
  p.tBotao = entrada.apertou ? a.memoria : p.tBotao - dt;
  if (p.noChao) p.pulando = false;
  if (p.tBotao > 0 && p.tBorda > 0) {
    p.vy = -gSobe * a.ateTopo;
    p.tBotao = p.tBorda = 0; // sem zerar os dois, um aperto vira dois pulos
    p.pulando = true;
  }
  if (p.pulando && !entrada.segura) p.vy = Math.max(p.vy, -Math.sqrt(2 * gSobe * a.alturaMinima)); // soltou cedo: pulo curto

  const antes = p.vy;
  p.vy = Math.min(p.vy + (p.vy < 0 ? gSobe : gDesce) * dt, a.quedaMaxima);
  const bateu = mover(p, p.vx * dt, (antes + p.vy) / 2 * dt); // média das duas velocidades: a altura sai igual em qualquer taxa
  p.noChao = bateu.chao;
  if (bateu.chao || (bateu.teto && p.vy < 0)) p.vy = 0;
}
```

## A colisão

Troque `moverEmBlocos` pela colisão do seu jogo, se ele já tiver uma. O contrato é: desloque `p`, resolva a batida e devolva `{ chao, teto }`.

```js scripts/plataforma.mjs#blocos
/** Colisão com retângulos { x, y, l, a } (canto de cima à esquerda). Um eixo por vez, senão o personagem prende na quina. */
export const moverEmBlocos = (blocos, largura, altura) => (p, dx, dy) => {
  const toca = (b) => p.x < b.x + b.l && p.x + largura > b.x && p.y < b.y + b.a && p.y + altura > b.y;
  const bateu = { chao: false, teto: false };
  p.x += dx;
  for (const b of blocos) if (toca(b)) { p.x = dx > 0 ? b.x - largura : b.x + b.l; p.vx = 0; }
  p.y += dy;
  for (const b of blocos) if (toca(b)) {
    if (dy > 0) { p.y = b.y - altura; bateu.chao = true; } else { p.y = b.y + b.a; bateu.teto = true; }
  }
  return bateu;
};
```

## No laço do jogo

Não executado aqui: este laço depende do seu teclado e da sua tela.

```js
const mover = moverEmBlocos(fase.blocos, 16, 32), jogador = novoPersonagem(100, 0), teclas = new Set(), DT = 1 / 60;
let sobra = 0, antes = performance.now(), apertou = false;
addEventListener('keydown', (e) => { if (e.code === 'Space' && !e.repeat) apertou = true; teclas.add(e.code); });
addEventListener('keyup', (e) => teclas.delete(e.code));
function quadro(agora) {
  sobra = Math.min(sobra + (agora - antes) / 1000, 0.25); antes = agora;
  for (; sobra >= DT; sobra -= DT) {
    passo(jogador, { direcao: teclas.has('KeyD') - teclas.has('KeyA'), apertou, segura: teclas.has('Space') }, DT, mover);
    apertou = false; // um aperto vale para um passo; a memória do botão cuida do resto
  }
  desenhar(jogador);
  requestAnimationFrame(quadro);
}
```

## No Phaser

O Arcade Physics já integra a velocidade por conta própria, e a altura do pulo muda com a taxa de física. Escolha um dono para o movimento:

- **`passo` manda** (recomendado): crie o personagem como imagem comum, sem corpo, chame `passo` no laço de passo fixo e copie `x` e `y` para ele. Leia os blocos da camada de tilemap e monte a lista `{ x, y, l, a }`.
- **O Arcade manda:** desligue a gravidade do corpo com `body.setAllowGravity(false)` e escreva `body.velocity` a cada passo. A tolerância de borda e a memória do botão continuam valendo. Aceite uma diferença pequena de altura entre 60 e 144 Hz, ou fixe `physics.arcade.fps`.

## Conferir

Rode `node scripts/plataforma.mjs --teste` na pasta da skill. No jogo, guarde o `y` ao sair do chão e o menor `y` até pousar: a diferença é a altura pedida.

## Só na web

- **Aba em segundo plano:** o navegador para o laço, e a volta traz um salto enorme de tempo. O limite de 0,25 s na sobra evita que o personagem atravesse o chão.
- **Bloco mais fino que um passo:** a 720 px/s e 60 Hz, a queda anda 12 px por passo. Plataforma com menos que isso é atravessada; aumente a altura dela ou a taxa de física.
- **`keydown` repete** com a tecla segurada. Sem olhar `e.repeat`, o pulo sai sozinho para sempre.
