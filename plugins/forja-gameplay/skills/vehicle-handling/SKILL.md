---
name: vehicle-handling
description: Faz carro, moto ou nave ter dirigibilidade boa, com curva de aderência, direção que endurece em alta velocidade, derrapagem controlável e pisos diferentes, com um simulador que mede tudo. Use quando o carro parece sabão ou trilho, capota sozinho, não faz drift, ou quando pedirem "física de carro", "drift", "corrida" ou "rali".
metadata:
  forja-origem: complementar
  forja-verificacao: script, godot
---

# Vehicle handling

Quatro dos sete vídeos que deram origem a esta biblioteca são de corrida, e nenhum fala de dirigir. Um carro lindo que anda como sabão é um jogo ruim. O que faz a diferença é uma curva: quanto o pneu segura conforme escorrega, e como ele solta. Aqui estão o carro, a batida, a pista, o rival e a direção por tecla, controle e dedo, prontos para copiar. O limite: é arcade, em um plano.

## Quando usar

- O jogador controla algo que tem inércia e direção.
- O carro derrapa sem querer no teclado, derrapar é mais lento do que contornar, ou quem bate de frente fica preso.
- O rival sai da pista em toda curva.

**Não é esta skill:** visual do carro (`high-poly-hero`, `clear-coat`); sensação de velocidade (`camera-systems`, `motion-blur`); simulador profissional, que pede modelo de pneu e suspensão completos.

## Peça assim

> Crie a dirigibilidade de **[rali arcade]**: 0 a 100 em **[3,5 s]**, máxima de **[230 km/h]**, freio de mão que solta a traseira a mais de **[25°]**, com volta ao controle em menos de **[1 s]** no contraesterço, e gás total em curva que solta a traseira, deixa segurar o drift e não termina em rodada. Derrapar deixa a volta uns **[3%]** mais rápida. Pelo teclado, só o freio de mão solta a traseira. Raspar no muro endireita o carro, e o freio parado vira ré. Acelerar, frear e virar dividem o mesmo limite de aderência. Neve com aderência de **[0,5]**. Parta de `scripts/carro.mjs`, `batida.mjs` e `pista.mjs`, ajuste pelos números das tabelas e só depois ligue ao visual.

## Como fazer

1. **Defina números de design primeiro:** 0 a 100, máxima, distância de freada, ângulo do drift.
2. **Separe velocidade para a frente e para o lado.** Dirigir é decidir quanto da lateral o pneu mata.
3. **Use uma curva que satura e cai pouco.** Queda brusca depois do pico é o que faz o carro "escapar do nada".
4. **Reduza a direção com a velocidade.** Com o esterço todo a 200 km/h, 10% do volante já vira o carro 10° por segundo, e o volante inteiro vira os mesmos 10°: o pneu acabou, e o jogador só tem ligado e desligado. Com `estercoRapido` em 0,1, os 10% viram 2° e o volante inteiro, 11°.
5. **Dê um limite só a cada pneu.** O que ele gasta acelerando ou freando falta para segurar de lado (círculo de aderência). Daí saem o acelerador que solta a traseira, o freio fundo que tira a direção e o gelo que não deixa arrancar.
6. **Deixe a traseira mais firme que a dianteira** com até meio gás, para o carro não rodar sozinho. Freio de mão ou gás total soltam a traseira.
7. **Ajude sem avisar**, com duas ajudas: as rodas viram sozinhas para onde a traseira desliza (contraesterço automático), e o carro tende a apontar para onde anda (alinhamento). Sem elas, gás total em qualquer curva termina em rodada.
8. **Faça a derrapagem fechar a curva** (`arco`). O pneu sozinho não premia ninguém: a 90 km/h, com o gás no fundo, o carro de lado vira com 0,74 g, e aderindo, com 0,97. A derrapagem abre a curva e joga no muro. O `arco` gira a velocidade para onde o bico aponta, sem tirar rapidez, e leva os 0,74 a 1,48 g.
9. **Trate a tecla como tecla.** O gás do teclado é sempre total, então o passo 6 vira derrapagem sem querer. `comandar()` corta até 60% do gás conforme o volante, menos com o freio de mão puxado ou com o carro já de lado. É ela também que transforma o freio em ré.
10. **Escreva a batida e a ré junto com o primeiro muro.** Sem ré, quem bate de frente fica preso para sempre.
11. **Ligue o resto ao escorregamento da traseira:** som, partícula e tremor vêm de `deriva(carro)`, não do botão. Comece em 15° (ponto de partida). Não use o ângulo do centro do carro: manobrando a 15 km/h ele marca 17° sem nenhum pneu escorregar, e a traseira, 1°.

## Scripts

| Arquivo | O que tem | Rode |
|---|---|---|
| [carro.mjs](scripts/carro.mjs) | o modelo, os parâmetros, a ré e a ajuda para tecla | `node scripts/carro.mjs --tabela massa=900 potencia=320000` |
| [batida.mjs](scripts/batida.mjs) | muro, raspada e carro contra carro | explicado em [references/pista-e-batida.md](references/pista-e-batida.md) |
| [pista.mjs](scripts/pista.mjs) | pista por pontos, linha ideal, velocidade de cada curva, rival e tempo de volta | `node scripts/pista.mjs minha-pista.json arco=3` |
| [volante.mjs](scripts/volante.mjs) | tecla, analógico, gatilho e volante de toque no navegador | explicado em [references/web.md](references/web.md) |

`--tabela`, com os valores padrão:

| Piso | 0 a 100 | Freada de 100 a 0 | Na curva | Freio de mão | Volta ao controle | Gás total em curva | Contraesterço segura |
|---|---|---|---|---|---|---|---|
| Asfalto (1,15) | 3,4 s | 35 m | 0,97 g | 27° | 0,5 s | solta em 0,6 s, até 39° | 8° a 23° |
| Chuva (0,8) | 5,0 s | 49 m | 0,67 g | 23° | 0,6 s | solta em 0,7 s, até 44° | 23° a 24° |
| Neve (0,5) | 8,3 s | 76 m | 0,42 g | 17° | 0,7 s | solta em 0,8 s, até 49° | 24° a 25° |

Os graus são o ângulo entre a frente do carro e o movimento do eixo de trás, que é o que `deriva` devolve.

- **Na curva:** o que o carro entrega com a traseira presa é 84% da aderência, porque a frente cede antes. O raio mínimo é `v² ÷ (0,84 × aderência × 9,81)`: 81 m a 100 km/h no asfalto. Com a aderência inteira na conta, a tabela de velocidade põe o rival fora da pista. Mudou `firmezaFrente`? Leia o número novo em `--tabela`, ou chame `curvaMaxima(p)`.
- **Gás total em curva,** direto no modelo, sem `comandar()`: tempo até passar de 15°, saindo de 54 km/h com volante no máximo; depois, o maior ângulo em 10 s sem nenhuma correção, de 43 a 108 km/h.
- **Contraesterço segura:** faixa do ângulo por 3 s, com gás total e um motorista simples que mira 25°. No asfalto o ângulo fecha conforme a velocidade sobe, porque falta potência para manter as rodas soltas.

O limite único está nestas linhas do script. `alfa` é o ângulo de escorregamento do eixo, em radianos; `rig`, a rigidez do pneu; `limite`, o que o eixo aguenta no total, em newtons; e `fx`, a força de tração ou de freio que ele já está usando. Segure `fx` abaixo de `limite` antes de chamar, senão a raiz dá `NaN`; o script para em 94% dele (é o que `sobra` define):

```js scripts/carro.mjs#pneu
/** Fração da força lateral: cresce com o ângulo de escorregamento, chega ao pico e cai pouco. A queda suave é o que deixa o drift controlável. */
export const curvaPneu = (alfa, rig) => Math.sin(1.45 * Math.atan(alfa * rig));
/** O pneu tem um limite só (círculo de aderência): o que ele gasta em fx, acelerando ou freando, falta para segurar de lado. */
export const lateral = (alfa, rig, fx, limite) => -curvaPneu(alfa, rig) * Math.sqrt(limite * limite - fx * fx);
```

Medido em uma curva a 100 km/h, durante 1 s: sem freio o carro vira 20°; com meio freio, 12°; com freio fundo, 2°. Freia-se antes da curva, ou aos poucos dentro dela.

O arco vem depois do pneu, e só com o carro andando para a frente:

```js scripts/carro.mjs#arco
/** Derrapar fecha a curva: gira a velocidade para onde o bico aponta, sem tirar rapidez. desvio: o ângulo da traseira, em radianos. Abaixo de uns 6° não faz nada. */
function arquear(c, desvio, p, dt) {
  const rapidez = Math.hypot(c.vx, c.vz), torto = Math.atan2(c.vz, c.vx);
  const g = p.arco * p.aderencia * Math.max(0, Math.abs(Math.sin(desvio)) - 0.1); // o que ele soma ao pneu
  const novo = torto - limitar(torto, (g * 9.81 * dt) / Math.max(rapidez, 5));
  c.vx = Math.cos(novo) * rapidez; c.vz = Math.sin(novo) * rapidez;
}
```

**Derrapar compensa?** Medido em `pista.mjs`, em uma pista de 1,4 km, com o mesmo carro dirigido dos dois jeitos: um rival no limite da aderência, em 52,7 s, e outro que derrapa nas curvas longas, sem ajuste para a pista.

| `arco` | Volta de quem derrapa | |
|---|---|---|
| 0 | 6% mais lenta | ele abre a curva e bate no muro |
| 1 | empata | |
| 2 (padrão) | 3% mais rápida | |
| 3 | 5% mais rápida | já parece kart |

Meça na sua pista: em outras três, com o padrão, o prêmio foi de 0 a 2%. Curva curta ou em S não dá tempo de derrapar.

## Da tecla para o carro

Entre o que a pessoa aperta e `passo()`, passe por aqui. Um rival de verdade também passa:

```js scripts/carro.mjs#comandar
/** Do que a pessoa aperta (0 ou 1 na tecla, 0 a 1 no gatilho) para o que passo() recebe: o freio vira ré, e o gás total não solta a traseira sem querer. */
export function comandar(c, { gas = 0, freio = 0, direcao = 0, mao = false }, p = PADRAO) {
  if (gas > 0 || c.vx > 1) c.marcha = 1;
  else if (freio > 0 && Math.hypot(c.vx, c.vz) < 1) c.marcha = -1; // só engata parado: rodando de costas, o freio ainda freia
  if (c.marcha < 0) { gas = -freio; freio = 0; }
  if (!mao && Math.abs(deriva(c, p)) < 12) gas *= 1 - p.corte * Math.abs(direcao) * Math.min(1, Math.abs(c.vx) / 18); // já derrapando, o gás volta inteiro
  return { gas, freio, direcao, mao };
}
```

Medido com um robô que imita gente, com tecla tudo ou nada e 0,1 a 0,2 s de atraso: com o corte, 1% da volta derrapando sem querer e 6 s fora da pista em duas voltas; sem ele, 14% e 17 s. Quem quer soltar a traseira só com o gás, no gatilho do controle, põe `corte` em 0. Falta o volante: tecla vai de 0 a 1 em 0,24 s, e não de uma vez.

Parâmetros que mudam o caráter do carro. Os padrões são ponto de partida; os efeitos foram medidos no asfalto, mudando um por vez:

| Parâmetro | Padrão | O que muda |
|---|---|---|
| `tracaoTras` | 0,6 | parte da força nas rodas de trás. Em 0,7 o drift se mantém até no asfalto, e o 0 a 100 sobe para 4,0 s |
| `sobra` | 0,35 | força lateral que resta com o pneu no limite. Em 0,5 o gás total abre só 30°, e a freada sobe para 38 m |
| `firmezaFrente` | 0,85 | resposta da frente. Em 1, a curva sobe para 1,13 g, e meio gás já derrapa 12° |
| `ajuda` | 0,7 | contraesterço automático. Em 0, gás total sem correção vira rodada |
| `alinha` | 0,25 | alinhamento com o movimento. Em 0,05 o carro roda; em 0,4 o gás total abre só 26° |
| `freioMao` | 0,15 | aderência lateral da traseira com o freio puxado. Em 0,35, o ângulo cai para 21° |
| `arco` | 2 | quanto derrapar fecha a curva, em vezes a aderência. Em 0, o gás total abre 54°. Para simulação, 0 |
| `re` | 12 | velocidade máxima de ré, em m/s |
| `corte` | 0,6 | parte do gás que sai com o volante no fundo, fora da derrapagem |

O modelo é de "bicicleta" (dois eixos), em um plano, com passo de 1/60 s e sem transferência de peso. Em terreno, some altura e inclinação por raios nas rodas. A ordem de cada passo: `comandar`, `passo`, batida no muro, lugar na pista e, com todos no lugar novo, batida entre os carros. Se mudar os parâmetros, passe os seus a todas as funções.

A frente do carro é (cos `ang`, sen `ang`) no plano x, z. Atenção: no estado, `vx` e `vz` são a velocidade **para a frente e para o lado do carro**. Para câmera e som, passe `noMundo(carro)`. O que empurra o carro (batida, vento, esteira) faz o caminho de volta por `empurrar`:

```js scripts/carro.mjs#eixos
/** O mesmo estado com vx e vz nos eixos do mundo, que é o que a câmera e o resto do jogo esperam. */
export const noMundo = (c) => ({ ...c, vx: Math.cos(c.ang) * c.vx - Math.sin(c.ang) * c.vz, vz: Math.sin(c.ang) * c.vx + Math.cos(c.ang) * c.vz });
/** A volta: põe no carro uma velocidade dada nos eixos do mundo. É como batida, vento e esteira mexem nele. */
export function empurrar(c, mx, mz) {
  c.vx = Math.cos(c.ang) * mx + Math.sin(c.ang) * mz;
  c.vz = Math.cos(c.ang) * mz - Math.sin(c.ang) * mx;
}
```

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Navegador (three.js, Canvas) | [references/web.md](references/web.md) | executado no Chromium |
| Godot | [references/godot.md](references/godot.md) | executado no Godot 4.8 |
| Qualquer uma, para pista, rival, muro e outro carro | [references/pista-e-batida.md](references/pista-e-batida.md) | executado em Node |

Unity e Unreal (não executado aqui; confirme na sua versão): `WheelCollider` e *Chaos Vehicles* pedem muito ajuste para ficar arcade. Leve para um componente o `passo()` e o `trombar()`, que são só conta, e confira contra a tabela de cima.

## Verifique

- `node scripts/pista.mjs sua-pista.json` diz a volta do rival e a de quem derrapa, com os seus parâmetros. O rival precisa fechar com 0 s fora do asfalto.
- Só no teclado, um iniciante completa uma volta sem rodar mais de 2 vezes, e bate de frente e sai sozinho, com a ré.
- A mesma pista dá tempos diferentes no seco e na neve.
- Copiou os módulos? `node scripts/carro.mjs --teste`, `batida.mjs --teste` e `pista.mjs --teste` conferem os números deste texto, e `volante.mjs --teste` dirige no Chrome com tecla e dedo de verdade (precisa da skill `input-handling` ao lado).

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs vehicle-handling` e `node bancada/godot.mjs vehicle-handling`.

## Armadilhas

- **Fórmula de pneu em baixa velocidade** divide por quase zero, treme e gira o carro parado quando se vira o volante. O script mede quanto cada roda anda de lado em relação a ela mesma e divide por pelo menos 4 m/s: roda parada não empurra, e devagar o carro segue o arco das rodas da frente. Com aderência acima de 1,5 e o resto no padrão, o passo de 1/60 s volta a tremer; use 1/120 s.
- **Freio que empurra para trás.** Na parada, a força de um passo inteiro inverte a velocidade, e o carro fica indo e voltando no lugar. Quando isso for acontecer, zere velocidade e giro. Com a ré, olhe também para que lado o motor empurra: `Math.sign(vx) || Math.sign(gas)`, senão essa trava segura o carro parado para sempre.
- **Freio que vira ré com o carro rodando de costas.** Depois de uma rodada a 90 km/h, segurar o freio precisa frear. Engate a ré só com o carro parado (`marcha`).
- **Velocidade no referencial errado** não dá erro: somar um empurrão do mundo direto em `vx` só funciona com o carro virado para x. Use `empurrar`.
- **Centro de massa alto** capota em qualquer curva. Baixe-o para perto do eixo.
- **Girar o carro direto no eixo Y** ("tanque"): simples e sem vida, sem peso na entrada da curva.
- **Ajustar com a câmera errada.** Câmera alta faz tudo parecer lento.

## Skills vizinhas

`fixed-timestep` é obrigatório. `camera-systems` segue o carro. `particles` recebe o escorregamento, e `audio-synthesis` (`references/som-continuo.md`) traz motor com marchas e pneu: passe a velocidade em m/s, o gás e a derrapagem de 0 a 1, `(|deriva| − 15°) ÷ 15°`. `input-handling` guarda as teclas que o `volante.mjs` lê. `enemy-ai` decide o que o rival quer; quem dirige é `pilotar()`.
