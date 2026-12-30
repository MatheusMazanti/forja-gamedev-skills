---
name: difficulty-balance
description: Ajusta a curva de dificuldade com simulação de jogadores iniciante, médio e experiente, achando saltos e trechos sem tensão antes do teste com pessoas. Use quando está "fácil demais", "impossível", todo mundo desiste no mesmo chefe, ou quando pedirem "balancear", "curva de dificuldade", "spawn de inimigos" ou "modo fácil".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Difficulty balance

Balancear no palpite tem um vício: quem faz o jogo joga bem demais. A simulação não substitui gente, mas mostra em segundos onde a curva dá um salto e evita gastar os primeiros testadores com erro de planilha.

## Quando usar

- Há dois ou mais encontros em sequência.
- As desistências se concentram em um ponto.
- O jogo é por turnos ou de cartas, com lutas em sequência e vida que não volta inteira.

**Não é esta skill:** um golpe domina os outros (`combat-system`); preço e ganho de moeda (`economy-progression`); o jogador não entendeu a regra (`onboarding-tutorial`: parece dificuldade, mas é comunicação).

## Peça assim

> Descreva os encontros da **[fase 1]** em JSON e rode `scripts/encontros.py`. Alvo para o jogador médio: vencer **[95%]** nas primeiras salas e **[50 a 60%]** no chefe, na primeira tentativa. Corrija mexendo primeiro na quantidade de atacantes juntos, depois no intervalo e só por último no dano. Mostre a tabela antes e depois.

## Como fazer

1. **Defina o alvo por ponto do jogo.** Primeira tentativa do jogador médio: 90 a 100% no começo, 60 a 80% no meio, 40 a 60% em chefe. Isso vale para encontro que se repete até passar. Se a derrota acaba com a corrida, o alvo é da corrida inteira: [lutas por turnos em sequência](#lutas-por-turnos-em-sequência).
2. **Simule** e procure saltos.
3. **Mexa na alavanca certa,** da mais justa para a mais bruta: quantos atacam juntos, tempo de aviso, espaço, intervalo, dano, vida. Vida demais só cansa.
4. **Suba em dentes de serra.** Pico, alívio, pico um pouco maior.
5. **Teste com pessoas** e troque os perfis do script pelos números reais.
6. **Ofereça opções** em vez de um "fácil" que ofende: menos dano recebido, mais tempo de reação, checkpoint extra.

## Encontros em tempo real

```bash
python3 scripts/encontros.py --exemplo > fase.json
python3 scripts/encontros.py fase.json --partidas 2000
```

Saída do exemplo (vence, resumida):

| Encontro | Iniciante | Médio | Experiente |
|---|---|---|---|
| sala 1 | 100% | 100% | 100% |
| sala 2 | 98% | 100% | 100% |
| sala 3 | 0% | 94% | 100% |
| chefe | 0% | 25% | 100% |

Abaixo da tabela vêm os avisos:

```text
! chefe: o jogador médio vence só 25%
! chefe: salto de dificuldade (94% para 25%)
! sala 3: o iniciante trava aqui (vence 0%)
```

O último é o que a média esconde. O script também avisa quando menos da metade dos iniciantes chega ao meio da fase.

O conserto segue a ordem do passo 3. Com um atacante por vez nas salas 2 e 3 (`"juntos": 1`), o iniciante vence 70% da sala 3, e o médio vence 45% do chefe. Encher a vida entre as salas não resolve: com `"cura_entre": 1`, o iniciante vence só 2% da sala 3. Se apenas o chefe ainda trava o iniciante, use as opções do passo 6.

O modelo é simples: chance de esquiva, precisão, dano por segundo e fila de atacantes. Não conhece espaço, item nem pânico, e não serve para turnos nem cartas. Use para comparar versões, não como previsão exata.

## Lutas por turnos em sequência

Cartas, RPG e masmorra, em que a vida gasta em uma luta falta na seguinte. Os alvos por encontro enganam: 80% em cada uma de 5 lutas dá 33% da corrida (`0,8⁵`). Faça a conta ao contrário. Para o médio vencer 40% da corrida, cada luta precisa, em média, de:

| Lutas na corrida | 3 | 5 | 8 | 15 |
|---|---|---|---|---|
| Vitória por luta | 74% | 83% | 89% | 94% |

A outra conta é o **orçamento de vida**: (vida + curas entre as lutas) ÷ lutas. Com 50 de vida, quatro curas de 10 e 5 lutas, são 18 por luta. O médio gasta perto disso, e o bom, uns três quartos.

Quem joga são três robôs. As faixas são ponto de partida:

| Robô | Como joga | Vence da corrida | Fora da faixa |
|---|---|---|---|
| simples | gasta o turno sem olhar o que o inimigo vai fazer | 0% a 15%, e metade chega à luta do meio | acima: a escolha não pesa. Falta um golpe que só a defesa segura |
| médio | olha o próximo golpe e responde a ele | 25% a 55% | abaixo: corte os golpes. Acima: falta tensão |
| bom | planeja o turno inteiro | 80% a 95% | abaixo: a sorte decide. Acima: ofereça um modo mais difícil |

**Antes de existir jogo,** um modelo em que cada ação ataca ou defende. No plano do inimigo, 0 é o turno de preparo, e `cresce` sobe os golpes a cada volta: sem isso, quem só se defende não perde nunca.

```bash
python3 scripts/sequencia.py --exemplo > corrida.json
python3 scripts/sequencia.py corrida.json --alavancas
```

```text
                     simples           médio             bom
luta           vence   perde   vence   perde   vence   perde
lobo            100%       6    100%       2    100%       1
javali          100%      22    100%       9    100%       9
alcateia         89%      27    100%      12    100%      12
urso             11%      22     82%      34    100%      21
velho             0%      15     51%      21     93%      23
corrida           0%             42%             93%
faixa               0% a 15%       25% a 55%       80% a 95%
orçamento: 18 de vida por luta (50 de vida e 40 de cura, em 5 lutas)
```

`perde` é a vida que sai na luta. **Mexa em um número por vez, e pouco:** aqui, com 10% de mudança em um só, a corrida do médio vai de:

| Mudança | O médio vence |
|---|---|
| golpes do inimigo, 10% a menos | 42% para 98% |
| vida do inimigo, 10% a menos | 42% para 83% |
| vida do herói, 10% a mais | 42% para 56% |
| cura entre as lutas, 10% a mais | 42% para 47% |

Os golpes são a alavanca mais forte, porque o que a defesa segura não custa nada. Use a cura para o ajuste fino.

**Com o jogo pronto,** troque o modelo pelos seus robôs. Grave a vida no fim de cada luta, de 200 corridas ou mais por robô, com 0 onde a corrida acabou:

```json
{ "vida": 50, "lutas": [{ "nome": "lobo", "cura": 10 }, { "nome": "velho" }],
  "corridas": { "simples": [[41, 0]], "medio": [[44, 12]], "bom": [[46, 27]] } }
```

```bash
python3 scripts/sequencia.py --medido medido.json
```

O `duelo.mjs`, da `turn-based-systems`, traz os três robôs e escreve esse arquivo com `--robos 200`. Com 200 corridas, a margem é de 7 pontos (`1,96 × √(0,25 ÷ 200)`).

## Ajuste automático

Funciona quando é invisível e ajuda pouco: mais cura depois de três mortes, menos atacantes juntos. Não faça o inimigo ficar mais forte porque a pessoa jogou bem. Quem descobre se sente punido.

## Verifique

- Nenhum salto acima de 35 pontos entre encontros seguidos no perfil médio.
- O iniciante chega pelo menos ao meio da fase.
- Em corrida por turnos: os três robôs dentro da faixa, e o bom vence pelo menos 40 pontos a mais que o simples.
- O teste com pessoas ficou a menos de 15 pontos da simulação. Se não, corrija os perfis.

## Armadilhas

- **Testar só com a equipe.**
- **Aumentar a vida do inimigo** para "dificultar". Aumenta a duração, não o desafio.
- **Balancear cada luta com a vida cheia.** Ninguém chega ao chefe assim. Meça a corrida inteira, com a vida que sobrou.
- **Um robô só.** O que joga ao acaso perde sempre, e o que planeja vence sempre: nenhum dos dois sozinho diz se a escolha pesa.
- **Morte sem lição:** o jogador precisa saber o que faria diferente.
- **Dificuldade que apaga conteúdo.** Quem escolhe fácil também quer ver o fim.

## Skills vizinhas

`enemy-ai` define a fila de ataque. `game-telemetry` traz os números reais. `accessibility` amplia as opções. `turn-based-systems` tem o motor de turnos, a intenção do inimigo e os robôs de cartas.
