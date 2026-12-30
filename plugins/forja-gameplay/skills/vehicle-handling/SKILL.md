---
name: vehicle-handling
description: Faz carro, moto ou nave ter dirigibilidade boa, com curva de aderência, direção que endurece em alta velocidade, derrapagem controlável e pisos diferentes, com um simulador que mede tudo. Use quando o carro parece sabão ou trilho, capota sozinho, não faz drift, ou quando pedirem "física de carro", "drift", "corrida" ou "rali".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Vehicle handling

Quatro dos sete vídeos que deram origem a esta biblioteca são de corrida, e nenhum fala de dirigir. Um carro lindo que anda como sabão é um jogo ruim. O que faz a diferença é uma curva: quanto o pneu segura conforme escorrega, e como ele solta.

## Quando usar

- O jogador controla algo que tem inércia e direção.

**Não é esta skill:** visual do carro (`high-poly-hero`, `clear-coat`); sensação de velocidade (`camera-systems`, `motion-blur`); simulador profissional, que pede modelo de pneu e suspensão completos.

## Peça assim

> Crie a dirigibilidade de **[rali arcade]**: 0 a 100 em **[3,5 s]**, máxima de **[230 km/h]**, freio de mão que solta a traseira a mais de **[25°]**, com volta ao controle em menos de **[1 s]** no contraesterço, e gás total em curva que solta a traseira, deixa segurar o drift e não termina em rodada. Acelerar, frear e virar dividem o mesmo limite de aderência. Neve com aderência de **[0,5]**. Parta de `scripts/carro.mjs`, ajuste pelos números da tabela e só depois ligue ao visual.

## Como fazer

1. **Defina números de design primeiro:** 0 a 100, máxima, distância de freada, ângulo do drift.
2. **Separe velocidade para a frente e para o lado.** Dirigir é decidir quanto da lateral o pneu mata.
3. **Use uma curva que satura e cai pouco.** Queda brusca depois do pico é o que faz o carro "escapar do nada".
4. **Reduza a direção com a velocidade.** Com o esterço todo a 200 km/h, 10% do volante já vira o carro 10° por segundo, e o volante inteiro vira os mesmos 10°: o pneu acabou, e o jogador só tem ligado e desligado. Com `estercoRapido` em 0,1, os 10% viram 2° e o volante inteiro, 11°.
5. **Dê um limite só a cada pneu.** O que ele gasta acelerando ou freando falta para segurar de lado (círculo de aderência). Daí saem o acelerador que solta a traseira, o freio fundo que tira a direção e o gelo que não deixa arrancar.
6. **Deixe a traseira mais firme que a dianteira** com até meio gás, para o carro não rodar sozinho. Freio de mão ou gás total soltam a traseira.
7. **Ajude sem avisar**, com duas ajudas: as rodas viram sozinhas para onde a traseira desliza (contraesterço automático), e o carro tende a apontar para onde anda (alinhamento). Sem elas, gás total em qualquer curva termina em rodada.
8. **Ligue o resto ao escorregamento da traseira:** som, partícula e tremor vêm de `deriva(carro)`, não do botão. Comece em 15° (ponto de partida). Não use o ângulo do centro do carro: manobrando a 15 km/h ele marca 17° sem nenhum pneu escorregar, e a traseira, 1°.

## Script

```bash
node scripts/carro.mjs --tabela
node scripts/carro.mjs --tabela massa=900 potencia=320000 estercoRapido=0.14
```

Saída com os valores padrão:

| Piso | 0 a 100 | Freada de 100 a 0 | Freio de mão | Volta ao controle | Gás total em curva | Contraesterço segura |
|---|---|---|---|---|---|---|
| Asfalto (1,15) | 3,4 s | 35 m | 31° | 0,7 s | solta em 0,6 s, até 54° | 9° a 25° |
| Chuva (0,8) | 5,0 s | 49 m | 24° | 0,7 s | solta em 0,6 s, até 58° | 25° |
| Neve (0,5) | 8,3 s | 76 m | 18° | 0,8 s | solta em 0,8 s, até 63° | 25° |

Os graus são o ângulo entre a frente do carro e o movimento do eixo de trás, que é o que `deriva` devolve.

- **Gás total em curva:** tempo até passar de 15°, saindo de 54 km/h com volante no máximo; depois, o maior ângulo em 10 s sem nenhuma correção, de 43 a 108 km/h.
- **Contraesterço segura:** faixa do ângulo por 3 s, com gás total e um motorista simples que mira 25°. No asfalto o ângulo fecha conforme a velocidade sobe, porque falta potência para manter as rodas soltas.

O limite único está nestas linhas do script. `alfa` é o ângulo de escorregamento do eixo, em radianos; `rig`, a rigidez do pneu; `limite`, o que o eixo aguenta no total, em newtons; e `fx`, a força de tração ou de freio que ele já está usando. Segure `fx` abaixo de `limite` antes de chamar, senão a raiz dá `NaN`; o script para em 94% dele (é o que `sobra` define):

```js scripts/carro.mjs#pneu
/** Fração da força lateral: cresce com o ângulo de escorregamento, chega ao pico e cai pouco. A queda suave é o que deixa o drift controlável. */
export const curvaPneu = (alfa, rig) => Math.sin(1.45 * Math.atan(alfa * rig));
/** O pneu tem um limite só (círculo de aderência): o que ele gasta em fx, acelerando ou freando, falta para segurar de lado. */
export const lateral = (alfa, rig, fx, limite) => -curvaPneu(alfa, rig) * Math.sqrt(limite * limite - fx * fx);
```

Medido em uma curva a 100 km/h, durante 1 s: sem freio o carro vira 20°; com meio freio, 12°; com freio fundo, 2°. Freia-se antes da curva, ou aos poucos dentro dela.

Parâmetros que mudam o caráter do carro. Os padrões são ponto de partida; os efeitos foram medidos no asfalto, mudando um por vez:

| Parâmetro | Padrão | O que muda |
|---|---|---|
| `tracaoTras` | 0,6 | parte da força nas rodas de trás. Em 0,7 o drift se mantém até no asfalto, e o 0 a 100 sobe para 4,0 s |
| `sobra` | 0,35 | força lateral que resta com o pneu no limite. Em 0,5 o gás total abre só 43°, e a freada sobe para 38 m |
| `firmezaFrente` | 0,85 | resposta da frente. Em 1, meio gás em curva já derrapa 18° |
| `ajuda` | 0,7 | contraesterço automático. Em 0, gás total sem correção vira rodada |
| `alinha` | 0,25 | alinhamento com o movimento. Em 0,1 o carro roda; em 0,4 o gás total abre só 36° |
| `freioMao` | 0,15 | aderência lateral da traseira com o freio puxado. Em 0,35, o ângulo cai para 23° |

O modelo é de "bicicleta" (dois eixos), em um plano, com passo de 1/60 s e sem transferência de peso. Leve para o jogo `PADRAO`, `novo`, `passo`, `deriva` e `noMundo`, e chame `passo(carro, { gas, freio, direcao, mao })` a cada passo fixo. Se mudar os parâmetros, passe os seus como terceiro argumento de `passo` e segundo de `deriva`. Em terreno, some altura e inclinação por raios nas rodas.

A frente do carro é (cos `ang`, sen `ang`) no plano x, z. Atenção: no estado, `vx` e `vz` são a velocidade **para a frente e para o lado do carro**. Para câmera, som ou colisão, passe `noMundo(carro)`, que devolve o mesmo estado com a velocidade nos eixos do mundo.

Nas engines (não executado aqui; confirme na sua versão):

- **Godot:** `VehicleBody3D` serve para protótipo; para arcade, este modelo sobre `CharacterBody3D` ou `RigidBody3D` dá mais controle.
- **Unity:** `WheelCollider` pede muito ajuste.
- **Unreal:** *Chaos Vehicles*.

## Verifique

- Um iniciante completa uma volta sem rodar mais de 2 vezes.
- Um jogador bom fica pelo menos 5% mais rápido usando drift.
- A mesma pista dá tempos diferentes no seco e na neve.
- `node scripts/carro.mjs --teste` confere os números das tabelas e que o carro anda reto, não derrapa sozinho com meio gás, solta com freio de mão e com gás total, não termina em rodada, recupera, manobra a 15 km/h sem acusar drift, sai do lugar com o volante no fundo e 10% de gás, para de vez quando freia em curva, não gira parado, e nunca soma mais de 1,15 g de freio, gás e curva, nem atravessado.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs vehicle-handling`.

## Armadilhas

- **Fórmula de pneu em baixa velocidade** divide por quase zero, treme e gira o carro parado quando se vira o volante. O script mede quanto cada roda anda de lado em relação a ela mesma e divide por pelo menos 4 m/s: roda parada não empurra, e devagar o carro segue o arco das rodas da frente. Com aderência acima de 1,5 e o resto no padrão, o passo de 1/60 s volta a tremer; use 1/120 s.
- **Freio que empurra para trás.** Na parada, a força de um passo inteiro inverte a velocidade, e o carro fica indo e voltando no lugar. Quando isso for acontecer, zere velocidade e giro.
- **Centro de massa alto** capota em qualquer curva. Baixe-o para perto do eixo.
- **Girar o carro direto no eixo Y** ("tanque"): simples e sem vida, sem peso na entrada da curva.
- **Ajustar com a câmera errada.** Câmera alta faz tudo parecer lento.

## Skills vizinhas

`fixed-timestep` é obrigatório. `particles` e `audio-synthesis` recebem o escorregamento. `enemy-ai` dirige os rivais pelo mesmo modelo.
