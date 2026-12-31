# Pista, rival e batida

**Prova:** executado em Node, por `scripts/pista.mjs --teste` e `scripts/batida.mjs --teste`. Tudo em metros, segundos e m/s, no plano x, z. Os módulos não desenham nada nem conhecem a engine.

## A pista é uma linha (testado em `scripts/pista.mjs`)

A pessoa desenha de 10 a 30 pontos no chão, na ordem da volta, com largura e piso. O resto sai deles:

```json
[ { "x": 0, "z": 0, "largura": 12, "piso": "asfalto" }, { "x": 90, "z": 0 }, { "x": 180, "z": 4, "piso": "neve" } ]
```

```bash
node scripts/pista.mjs minha-pista.json            # comprimento, curvas com raio e velocidade, volta do rival e de quem derrapa
node scripts/pista.mjs minha-pista.json arco=3 aderencia=1.3
```

Ele avisa quando uma curva é mais fechada do que a largura da pista com o muro (o lado de dentro dobra sobre si mesmo) e quando dois trechos se cruzam.

| Função | Para quê |
|---|---|
| `tracar(pontos)` | curva Catmull-Rom fechada, com um valor a cada 2 m de verdade: `x`, `z`, `ang`, `k` (1 ÷ raio, positivo à direita), `meia` (largura) e `piso`. A malha do asfalto, o muro, as placas e o minimapa leem daqui |
| `preparar(pontos, p)` | o mesmo, mais a linha ideal (`lado`) e a velocidade de cada ponto (`vel`). Leva uma fração de segundo: faça uma vez, na carga |
| `ponto(pista, s, lado)` | de distância na pista para o mundo: `{ x, z, ang }` |
| `largar(pista, s, lado, vx)` | um carro novo nesse lugar, virado para a frente. Fila de largada: `s` de `pista.total - 10`, `- 18`, e assim por diante |
| `avancar(pista, c)` | atualiza `c.s`, `c.lado` e `c.andou`. Volta é `Math.floor(c.andou / pista.total)`, e colocação é quem tem mais `andou`. Quem larga atrás da linha começa negativo. De ré ele diminui, então ir e voltar na chegada não conta volta |
| `desencalhar(c, pista, dt)` | devolve à pista o rival que ficou 2 s quase parado |
| `paraDentro(pista, cam, c.i)` | traz a câmera para dentro do muro. Entre `perseguir` e `enquadrar`, de `camera-systems`: em batida e rodada ela passava até 3,4 m para trás dele |
| `noPiso(pista, c.i, p)` | os parâmetros do carro com a aderência daquele trecho |

`projetar` procura o lugar do carro só a partir do último (`c.i`). Procurando na pista inteira, ele pularia de trecho em um cruzamento. Para teleportar o carro no meio da corrida: `Object.assign(c, largar(pista, s), { andou: c.andou })`. Sem o `i` novo, ele se perde; sem o `andou` antigo, a volta zera.

## O rival (testado em `scripts/pista.mjs`)

A velocidade que cada ponto aguenta sai do raio e do que o carro entrega na curva, e a freada anda de trás para a frente:

```js scripts/pista.mjs#velocidades
/** A velocidade que cada ponto da linha aguenta, em m/s. entrega: a parte da aderência que o carro usa na curva, curvaMaxima(p) ÷ p.aderencia. */
export function velocidades(pista, p = PADRAO, { entrega = curvaMaxima(p) / p.aderencia, max = 65, freia = 0.7 } = {}) {
  const { n } = pista, v = (i) => ((i % n) + n) % n, onde = (i) => ponto(pista, i * pista.trecho, pista.lado[v(i)]);
  const g = pista.piso.map((piso) => 9.81 * aderenciaDe(piso, p));
  const raio = pista.lado.map((_, i) => {
    const a = onde(i - 4), b = onde(i), c = onde(i + 4), vira = giroCurto(Math.atan2(c.z - b.z, c.x - b.x) - Math.atan2(b.z - a.z, b.x - a.x));
    return (Math.hypot(b.x - a.x, b.z - a.z) + Math.hypot(c.x - b.x, c.z - b.z)) / 2 / Math.max(1e-4, Math.abs(vira));
  });
  const vel = raio.map((r, i) => Math.min(max, Math.sqrt(r * g[i] * entrega)));
  for (let k = 2 * n - 1; k >= 0; k--) { // de trás para a frente: a freada começa antes da curva, e quem já está virando tem menos pneu para frear
    const i = k % n, j = (i + 1) % n, usa = Math.min(1, vel[j] ** 2 / (raio[j] * g[j] * entrega));
    vel[i] = Math.min(vel[i], Math.sqrt(vel[j] ** 2 + 2 * freia * g[i] * Math.sqrt(1 - usa * usa) * pista.trecho));
  }
  return vel;
}
```

Quem dirige persegue um ponto na linha ideal e devolve os mesmos comandos que o teclado:

```js scripts/pista.mjs#pilotar
/** O rival: persegue um ponto à frente na linha ideal e respeita a velocidade de cada curva. habilidade: 1 é o limite do carro. desvio: metros para o lado, para ultrapassar. */
export function pilotar(c, pista, p, { habilidade = 1, desvio = 0 } = {}) {
  const v = Math.hypot(c.vx, c.vz), frente = 5 + v * 0.38, s = c.s + frente, cabe = em(pista, pista.meia, s) - 1.7;
  const alvo = ponto(pista, s, limitar(em(pista, pista.lado, s) + desvio, cabe)); // o desvio não passa da beira do asfalto
  const falta = giroCurto(Math.atan2(alvo.z - c.z, alvo.x - c.x) - c.ang), roda = Math.atan((2 * p.entreEixos * Math.sin(falta)) / frente);
  const escorrega = 1 + (v * v) / (250 * p.aderencia); // em alta, o pneu anda de lado: pede mais volante
  const limite = em(pista, pista.vel, c.s + v * 0.12) * habilidade, solta = 1 - limitar(Math.max(0, Math.abs(deriva(c, p)) - 5) / 8, 1); // a traseira saiu: alivia
  return { direcao: limitar((roda * escorrega) / estercoEm(v, p), 1), gas: solta * limitar(Math.max(0, (limite - v) * 0.5 + 0.2), 1), freio: limitar(Math.max(0, (v - limite) * 0.35 - 0.2), 1), mao: false };
}
```

- **`habilidade` de 0,85 a 1.** Na pista de teste, 0,85 faz 59,7 s por volta e 1 faz 52,7 s, sem sair do asfalto. Com 1,03 ele já é mais lento, porque passa do ponto.
- **Com a aderência inteira na conta** (`entrega: 1`), o rival de habilidade 1 sai da pista e bate no muro.
- **`desvio`,** em metros, tira o rival da linha, até a beira do asfalto: quando houver alguém mais lento até 16 m à frente e a menos de 2,4 m de lado, leve-o aos poucos a 3 m para o outro lado (ponto de partida).
- **Ele não sabe dar ré.** Um empurrão que o deixe de frente para o muro o prende ali para sempre: largado a 90° e a 120° da pista, junto ao muro, não saiu em 15 s. Chame `desencalhar` a cada passo dele, fora da contagem da largada.
- **O robô que derrapa** é `derrapar`, e o que imita gente no teclado, `teclar`. Servem de régua, não de adversário.

A corrida sem tela, que mede um ajuste em menos de um segundo. É a mesma ordem do laço do jogo:

```js scripts/pista.mjs#correr
/** Uma corrida sem tela. Devolve o tempo de cada volta, os segundos com o carro fora do asfalto e a parte do tempo derrapando. */
export function correr(pista, piloto, p = PADRAO, { voltas = 2, dt = 1 / 60, ...op } = {}) {
  const c = largar(pista, 0, pista.lado[0], pista.vel[0] * 0.9), r = { voltas: [], fora: 0, solto: 0, batidas: 0 }; let t = 0, cruzou = 0;
  for (; r.voltas.length < voltas && t < 200 * voltas; t += dt) {
    const q = noPiso(pista, c.i, p), comandos = comandar(c, piloto(c, pista, q, op), q);
    passo(c, comandos, q, dt);
    if (baterNoMuro(c, parede(pista, c)) > 2) r.batidas++;
    avancar(pista, c);
    if (c.andou >= pista.total * (r.voltas.length + 1)) { r.voltas.push(t - cruzou); cruzou = t; }
    if (Math.abs(c.lado) > pista.meia[c.i] - 0.95) r.fora += dt;
    if (Math.abs(deriva(c, q)) > 15) r.solto += dt;
  }
  return { ...r, volta: r.voltas.length === voltas ? r.voltas.at(-1) : Infinity, solto: r.solto / t, carro: c };
}
```

## Batida (testado em `scripts/batida.mjs`)

Cada carro são dois círculos, um na frente e um atrás. O empurrão acontece no ponto do toque, e não no centro: é isso que gira o carro e o deixa paralelo ao muro, sem roteiro nenhum.

```js scripts/batida.mjs#trombar
/** Cada carro são dois círculos, um na frente e um atrás, em metros. */
export const FORMA = { raio: 0.95, meio: 1.1 };

/** Um toque no ponto (x, z). n: para onde o carro a é empurrado. fundo: metros que um entrou no outro. b: o outro carro, ou null se for muro.
 *  volta: quanto quica, de 0 a 1. raspa: atrito da lataria. Devolve a velocidade do choque, em m/s, para som, faísca e dano. */
export function trombar(a, b, { x, z, nx, nz, fundo }, { pa = PADRAO, pb = pa, volta = 0.2, raspa = 0.2 } = {}) {
  const corpos = [[a, pa, 1], [b, pb, -1]].filter(([c]) => c).map(([c, p, lado]) => { const { vx, vz } = noMundo(c); return { c, p, lado, vx, vz, rx: x - c.x, rz: z - c.z }; });
  const soma = (f) => corpos.reduce((s, k) => s + f(k), 0), braco = (k, ux, uz) => k.rx * uz - k.rz * ux;
  const rapidez = (ux, uz) => soma((k) => k.lado * (k.vx * ux + k.vz * uz + k.c.giro * braco(k, ux, uz))); // com que velocidade os dois se separam no ponto do toque
  const cede = (ux, uz) => soma((k) => 1 / k.p.massa + braco(k, ux, uz) ** 2 / k.p.inercia);
  const bater = (ux, uz, j) => { for (const k of corpos) { const f = k.lado * j; k.vx += (ux * f) / k.p.massa; k.vz += (uz * f) / k.p.massa; k.c.giro += (f * braco(k, ux, uz)) / k.p.inercia; } };
  const leve = soma((k) => 1 / k.p.massa);
  for (const k of corpos) { const d = (k.lado * fundo) / k.p.massa / leve; k.c.x += nx * d; k.c.z += nz * d; } // desencosta: o mais leve anda mais
  const contra = -rapidez(nx, nz);
  if (contra <= 0) return 0; // já estão se afastando
  const j = ((1 + volta) * contra) / cede(nx, nz);
  bater(nx, nz, j);
  bater(-nz, nx, limitar(-rapidez(-nz, nx) / cede(-nz, nx), raspa * j)); // a raspada tira velocidade ao longo do muro
  for (const k of corpos) empurrar(k.c, k.vx, k.vz);
  return contra;
}

const circulo = (c, ponta) => ({ x: c.x + Math.cos(c.ang) * FORMA.meio * ponta, z: c.z + Math.sin(c.ang) * FORMA.meio * ponta });
/** parede(x, z) devolve { nx, nz, dist }: para que lado fica o livre, e a distância até ela, negativa do outro lado. Chame depois de passo(). */
export function baterNoMuro(c, parede, op) {
  let forca = 0;
  for (const ponta of [1, -1]) {
    const { x, z } = circulo(c, ponta), { nx, nz, dist } = parede(x, z), fundo = FORMA.raio - dist;
    if (fundo > 0) forca = Math.max(forca, trombar(c, null, { x: x - nx * FORMA.raio, z: z - nz * FORMA.raio, nx, nz, fundo }, op));
  }
  return forca;
}
/** Uma vez por par de carros, depois que todos andaram. */
export function baterCarros(a, b, op) {
  let forca = 0;
  if (Math.hypot(a.x - b.x, a.z - b.z) > 2 * (FORMA.meio + FORMA.raio)) return forca;
  for (const i of [1, -1]) for (const j of [1, -1]) {
    const p = circulo(a, i), q = circulo(b, j), d = Math.hypot(p.x - q.x, p.z - q.z), fundo = 2 * FORMA.raio - d;
    if (fundo <= 0) continue;
    const [nx, nz] = d > 1e-6 ? [(p.x - q.x) / d, (p.z - q.z) / d] : [1, 0]; // no mesmo lugar, qualquer lado serve
    forca = Math.max(forca, trombar(a, b, { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, nx, nz, fundo }, op));
  }
  return forca;
}
```

- **Muro da pista:** `baterNoMuro(c, parede(pista, c))`, com o muro a 2,5 m do asfalto. Em outro cenário, escreva a sua `parede(x, z)`.
- **Colisor da engine:** ele já dá o ponto, a normal e a profundidade. Chame `trombar` direto, com a velocidade de **antes** de a engine deslizar o carro.
- **O número que volta** é a velocidade do choque. Abaixo de 2 m/s é raspada: som de lata e faísca. Acima, pancada, tremor e dano (ponto de partida).
- **Carros de massas diferentes:** passe `{ pa, pb }`. O mais leve sente mais.

Medido a 25 m/s, com o gás no fundo e o volante solto:

| Ângulo contra o muro | 10° | 20° | 30° | 45° | 55° | 90° |
|---|---|---|---|---|---|---|
| Velocidade 0,5 s depois | 27 m/s | 25 | 23 | 17 | 13 | 0 |

Até 55° o carro se endireita e segue. De frente, só a ré solta.

## Armadilhas

- **Batida antes de `passo()`** deixa o carro dentro do muro no quadro desenhado. Primeiro todos andam, depois todos batem.
- **Só empurrar a posição para fora,** sem mexer na velocidade: o carro continua acelerando contra o muro e gruda nele.
- **Tirar a velocidade contra o muro pelo centro do carro,** sem girar: o bico fica apontado para o muro, e o jogador briga com o volante.
- **Parede com quina** (caixa, emenda de malha) engancha. No jogo de pista, o muro calculado por `parede` não tem emenda.
