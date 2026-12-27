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

> Crie a dirigibilidade de **[rali arcade]**: 0 a 100 em **[3,5 s]**, máxima de **[230 km/h]**, freio de mão que solta a traseira a mais de **[25°]** e volta ao controle em menos de **[1 s]** com contraesterço. Neve com aderência de **[0,5]**. Parta de `scripts/carro.mjs`, ajuste pelos números da tabela e só depois ligue ao visual.

## Como fazer

1. **Defina números de design primeiro:** 0 a 100, máxima, distância de freada, ângulo do drift.
2. **Separe velocidade para a frente e para o lado.** Dirigir é decidir quanto da lateral o pneu mata.
3. **Use uma curva que satura e cai pouco.** Queda brusca depois do pico é o que faz o carro "escapar do nada".
4. **Reduza a direção com a velocidade.** Esterço total a 200 km/h só serve para rodar.
5. **Deixe a traseira mais firme que a dianteira** no estado normal, e solte-a com freio de mão ou acelerador.
6. **Limite também tração e freio pela aderência.** Senão o carro acelera no gelo como no asfalto. Nosso primeiro modelo tinha esse defeito, e o teste pegou.
7. **Ajude sem avisar:** leve contraesterço automático e alinhamento em reta.
8. **Ligue o resto ao escorregamento:** som, partícula e tremor vêm dele, não do botão.

## Script

```bash
node scripts/carro.mjs --tabela
node scripts/carro.mjs --tabela massa=900 potencia=320000 estercoRapido=0.14
```

Saída com os valores padrão:

| Piso | 0 a 100 | Freada de 100 a 0 | Ângulo com freio de mão | Volta ao controle |
|---|---|---|---|---|
| Asfalto (1,15) | 3,4 s | 33 m | 31° | 0,9 s |
| Chuva (0,8) | 5,0 s | 46 m | 22° | 1,3 s |
| Neve (0,5) | 8,3 s | 72 m | 15° | 4,2 s |

O modelo é de "bicicleta" (dois eixos), em um plano, com passo de 1/60 s. As funções `passo` e `novo` podem ir para o jogo; em terreno, some altura e inclinação por raios nas rodas.

- **Godot:** `VehicleBody3D` serve para protótipo; para arcade, este modelo sobre `CharacterBody3D` ou `RigidBody3D` dá mais controle.
- **Unity:** `WheelCollider` pede muito ajuste; **Unreal:** *Chaos Vehicles*.

## Verifique

- `node scripts/carro.mjs --teste`: anda reto, não derrapa sozinho, solta e recupera.
- Um iniciante completa uma volta sem rodar mais de 2 vezes.
- Um jogador bom fica pelo menos 5% mais rápido usando drift.
- A mesma pista dá tempos diferentes no seco e na neve.

## Armadilhas

- **Fórmula de pneu em baixa velocidade** divide por quase zero e treme. O script troca por amortecimento abaixo de 1 m/s.
- **Centro de massa alto** capota em qualquer curva. Baixe-o para perto do eixo.
- **Girar o carro direto no eixo Y** ("tanque"): simples e sem vida, sem peso na entrada da curva.
- **Ajustar com a câmera errada.** Câmera alta faz tudo parecer lento.

## Skills vizinhas

`fixed-timestep` é obrigatório. `particles` e `audio-synthesis` recebem o escorregamento. `enemy-ai` dirige os rivais pelo mesmo modelo.
