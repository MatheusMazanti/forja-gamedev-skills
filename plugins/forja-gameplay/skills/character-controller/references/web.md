# Character controller na web

**Prova:** executado em Node, em `scripts/plataforma.mjs --teste`: altura, tempos, borda, memória do botão, colisão, plataforma vazada e quina a 30, 60, 144 e 240 Hz.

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
export const novoPersonagem = (x = 0, y = 0) => ({ x, y, vx: 0, vy: 0, noChao: false, naVazada: false, descendo: false, virando: false, pulando: false, tBorda: 0, tBotao: 0 });

const rumoA = (v, alvo, max) => v < alvo ? Math.min(v + max, alvo) : Math.max(v - max, alvo);

/** Um passo fixo. entrada: { direcao: -1 a 1, apertou, segura, baixo }. mover(p, dx, dy) desloca, trata a colisão e devolve { chao, teto, vazada }. */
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
  p.descendo = Boolean(entrada.baixo) && p.naVazada && p.tBotao > 0; // baixo + pulo: desce da plataforma vazada, em vez de pular
  if (p.descendo) p.tBorda = p.tBotao = 0;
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
  p.naVazada = Boolean(bateu.vazada);
  if (bateu.chao || (bateu.teto && p.vy < 0)) p.vy = 0;
}
```

## A colisão

Troque `moverEmBlocos` pela colisão do seu jogo, se ele já tiver uma. O contrato é: desloque `p`, resolva a batida e devolva `{ chao, teto, vazada }`. `vazada` diz que só uma plataforma vazada o segura, e `p.descendo` pede para soltá-lo dela neste passo.

```js scripts/plataforma.mjs#blocos
const FIO = 1e-6; // encostar não é entrar, mesmo com o erro de arredondamento
/** Colisão com retângulos { x, y, l, a, vazada } (canto de cima à esquerda). Um eixo por vez, senão o personagem prende na quina.
 *  vazada: true só segura quem vem de cima. quina: até quanto a cabeça pode raspar em um bloco e ainda passar ao lado dele. */
export const moverEmBlocos = (blocos, largura, altura, quina = largura / 4) => (p, dx, dy) => {
  const toca = (b) => p.x < b.x + b.l - FIO && p.x + largura > b.x + FIO && p.y < b.y + b.a - FIO && p.y + altura > b.y + FIO;
  const entrou = (b) => !b.vazada && toca(b), pesAntes = p.y + altura;
  const bateu = { chao: false, teto: false, vazada: false };
  p.x += dx;
  for (const b of blocos) if (entrou(b)) { p.x = dx > 0 ? b.x - largura : b.x + b.l; p.vx = 0; }
  p.y += dy;
  if (dy < 0) { // a cabeça raspou? Tenta sair pelo lado mais perto, e o pulo continua
    const x = p.x, saidas = blocos.filter(entrou).flatMap((b) => [b.x - largura, b.x + b.l]).filter((s) => Math.abs(s - x) <= quina + FIO);
    for (const s of saidas.sort((a, b) => Math.abs(a - x) - Math.abs(b - x))) { p.x = s; if (!blocos.some(entrou)) return bateu; }
    p.x = x;
  }
  for (const b of blocos) if (entrou(b)) {
    if (dy > 0) { p.y = b.y - altura; bateu.chao = true; } else { p.y = b.y + b.a; bateu.teto = true; }
  }
  // As vazadas ficam por último: com um pé no bloco cheio e outro nela, ele está no cheio, e baixo + pulo pula.
  if (dy > 0 && !p.descendo) for (const b of blocos) if (b.vazada && pesAntes <= b.y + FIO && toca(b)) { p.y = b.y - altura; bateu.chao = bateu.vazada = true; }
  return bateu;
};
```

Plataforma que se atravessa por baixo leva `vazada: true`: `{ x: 120, y: 152, l: 64, a: 4, vazada: true }`. Baixo + pulo desce dela; com um pé em bloco cheio, pula. `lerFase`, de `level-design`, monta a lista a partir da fase desenhada em letras.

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
    passo(jogador, { direcao: teclas.has('KeyD') - teclas.has('KeyA'), apertou, segura: teclas.has('Space'), baixo: teclas.has('KeyS') }, DT, mover);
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
- **Corpo mais baixo que um passo de queda:** a 720 px/s e 30 Hz, a queda anda 24 px por passo. Um corpo de 32 px pousa até em plataforma de 2 px; um de 16 px pode atravessá-la. Use 60 Hz, ou uma queda máxima menor que `altura do corpo ÷ dt`.
- **`keydown` repete** com a tecla segurada. Sem olhar `e.repeat`, o pulo sai sozinho para sempre.
