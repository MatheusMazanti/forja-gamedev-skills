# Physics fundamentals na web

**Prova:** executado em Node, em `scripts/atravessa.mjs --teste`: a conta do atravessamento contra 11 mil simulações, a varredura contra 3 mil trajetos andados de milésimo em milésimo, 6 mil passos em uma sala fechada a até 5.000 m/s, e 300 personagens que nascem pousados.

Muito jogo web não precisa de motor de física: caixas alinhadas, um personagem e tiros cabem em 40 linhas. Precisa de pilha, junta ou corpo que gira? Use um motor pronto, como o Rapier ou o Jolt (`jolt-physics`). O passo fixo, nos dois casos, é o da `fixed-timestep`.

## Sem motor: varrer e deslizar

Um círculo contra caixas alinhadas, ou uma esfera contra caixas 3D. Nenhuma velocidade atravessa, e não há CCD para ligar:

```js scripts/atravessa.mjs#varrer
/** Leva um círculo (ou uma esfera) de a até b e devolve o primeiro toque: { t, caixa, normal }, com t de 0 a 1, ou null. Pontos são [x, y] ou [x, y, z]; caixa é { min, max }.
 *  A quina da caixa conta como reta: em diagonal, o toque vem até 0,41 raio antes. */
export function varrer(a, b, raio, caixas) {
  let melhor = null;
  for (const caixa of caixas) {
    let entra = -Infinity, sai = Infinity, eixo = -1;
    for (let i = 0; i < a.length; i++) {
      const min = caixa.min[i] - raio, max = caixa.max[i] + raio, d = b[i] - a[i];
      if (!d) { if (a[i] <= min || a[i] >= max) sai = -Infinity; continue; }
      const t1 = (min - a[i]) / d, t2 = (max - a[i]) / d;
      if (Math.min(t1, t2) > entra) { entra = Math.min(t1, t2); eixo = i; }
      sai = Math.min(sai, Math.max(t1, t2));
    }
    if (eixo < 0 || entra < 0 || entra > 1 || entra >= sai || entra >= (melhor?.t ?? Infinity)) continue; // quem já começa dentro não é varrido: deslizar() o tira antes
    melhor = { t: entra, caixa, normal: a.map((_, i) => (i === eixo ? -Math.sign(b[i] - a[i]) : 0)) };
  }
  return melhor;
}
/** Tira de dentro das caixas, pelo lado mais perto: quem nasceu pousado (0,3 não é 0,1 + 0,2), a plataforma que subiu, a porta que fechou. */
export function soltar(pos, raio, caixas) {
  const p = [...pos];
  for (let volta = 0, mexeu = true; mexeu && volta < 4; volta++) { // saindo de uma, pode entrar na vizinha
    mexeu = false;
    for (const { min, max } of caixas) {
      const saidas = p.flatMap((x, i) => [[x - min[i] + raio, i, min[i] - raio - 1e-4], [max[i] + raio - x, i, max[i] + raio + 1e-4]]); // quanto falta para sair por cada lado
      if (saidas.some(([falta]) => falta <= 0)) continue;
      const [, eixo, ate] = saidas.reduce((a, b) => (b[0] < a[0] ? b : a));
      p[eixo] = ate; mexeu = true;
    }
  }
  return p;
}
/** Anda e desliza pelas paredes, em qualquer velocidade. Devolve a posição nova e a velocidade que sobrou. */
export function deslizar(pos, vel, raio, caixas, dt) {
  let p = soltar(pos, raio, caixas), v = [...vel], resta = dt;
  for (let k = 0; k < 4 && resta > 1e-9; k++) { // cada volta gasta uma parede: canto de sala usa duas, ou três em 3D
    const ate = p.map((x, i) => x + v[i] * resta), toque = varrer(p, ate, raio, caixas);
    if (!toque) return { pos: ate, vel: v };
    p = p.map((x, i) => x + v[i] * resta * toque.t + toque.normal[i] * 1e-4); // 0,1 mm de folga: encostado de verdade, o próximo passo já começa dentro
    resta *= 1 - toque.t;
    v = v.map((x, i) => (toque.normal[i] ? 0 : x));
  }
  return { pos: p, vel: v };
}
```

- **Tiro:** `const t = varrer(antes, agora, raio, alvos)`. `t.caixa` é quem levou. Ponha o dono do dado na própria caixa: `{ min, max, inimigo }`.
- **Personagem:** `({ pos, vel } = deslizar(pos, vel, raio, paredes, dt))`. Está no chão quando a velocidade para baixo voltou zerada. Plataforma e porta: mova a caixa antes. Quem ficou dentro dela é empurrado para fora; de lado, some você o que a plataforma andou.
- **Camadas:** passe só a lista em que aquele corpo bate. A tabela da skill vira uma lista por linha.
- **Muitas caixas:** com mais de umas 200 por corpo, separe em casas de uma grade e varra só as vizinhas.
- **Parede girada:** não cabe aqui. É a hora do motor pronto.

A conta do limite, se você quer decidir em código:

```js scripts/atravessa.mjs#conta
/** Velocidades-limite, na unidade de tamanho e parede por segundo. tamanho: o do objeto na direção em que ele anda.
 *  A física só olha onde o objeto está no fim de cada passo. Abaixo de 'parede', o centro nunca passa do meio dela sem ser visto, e ele é devolvido.
 *  Abaixo de 'gatilho', ao menos um passo cai em cima da área. */
export const limites = ({ tamanho, parede, hz = 60 }) => ({ parede: ((tamanho + parede) * hz) / 2, gatilho: (tamanho + parede) * hz });
/** De cada 1, quantos passam a esta velocidade: depende só de onde o passo cai. */
export const escapa = (velocidade, limite) => Math.max(0, 1 - limite / velocidade);
```

## Com o Rapier

Medido em 30/12/2026 com `@dimforge/rapier3d-compat` 0.21.0 ([registro do npm](https://registry.npmjs.org/@dimforge/rapier3d-compat)), em um script à parte, que não vai com a skill:

| O que muda | Medida |
|---|---|
| **`addForce` continua valendo** nos passos seguintes, até `resetForces` | uma chamada de 30 N em 1 kg deu 30 m/s em 1 s. Chamar a cada passo acumula |
| **Máscara de um lado só não bate** | os dois precisam se enxergar, ao contrário do Godot |
| **O raio antes do primeiro `world.step()`** não acha nada | crie o mundo, dê um passo, e só então consulte |
| **Virar `world.gravity`** não acorda ninguém | chame `wakeUp()` em cada corpo |
| Tirar o chão com `removeCollider(chao, true)` | acorda quem estava em cima |

Camada e máscara vão em um número só, com 16 bits de cada: `collider.setCollisionGroups((camada << 16) | mascara)`. Personagem e outros cinemáticos não avisam contato com estático nem entre si por padrão: ligue com `setActiveCollisionTypes`. Gatilho só avisa com `setActiveEvents(ActiveEvents.COLLISION_EVENTS)`. Plataforma anda por `setNextKinematicTranslation`, e não por `setTranslation`. Os nomes foram lidos no pacote; estas linhas não foram executadas aqui.

## Ver os colisores

No Rapier, `world.debugRender()` devolve `vertices` e `colors`, para uma `LineSegments` do three.js refeita a cada quadro. Sem motor, desenhe as mesmas caixas com `Box3Helper`, ou `strokeRect` no Canvas. Deixe a tecla no jogo durante todo o desenvolvimento.

## Só na web

- **Aba escondida.** Ao voltar, um `dt` de 10 s leva tudo de uma vez. A varredura segura, mas o jogo pula: limite o acúmulo, como na `fixed-timestep`.
- **`NaN` se espalha em silêncio:** uma divisão por zero, e o corpo some da tela. Um `console.assert(Number.isFinite(pos[0]))` por passo acha o culpado no primeiro quadro.
- **Colisão pela malha do three.js** com `Raycaster` custa todos os triângulos, a cada raio. Use caixas.
