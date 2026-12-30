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

**Não é esta skill:** um golpe domina os outros (`combat-system`); preço e ganho de moeda (`economy-progression`); o jogador não entendeu a regra (`onboarding-tutorial`: parece dificuldade, mas é comunicação).

## Peça assim

> Descreva os encontros da **[fase 1]** em JSON e rode `scripts/encontros.py`. Alvo para o jogador médio: vencer **[95%]** nas primeiras salas e **[50 a 60%]** no chefe, na primeira tentativa. Corrija mexendo primeiro na quantidade de atacantes juntos, depois no intervalo e só por último no dano. Mostre a tabela antes e depois.

## Como fazer

1. **Defina o alvo por ponto do jogo.** Primeira tentativa do jogador médio: 90 a 100% no começo, 60 a 80% no meio, 40 a 60% em chefe.
2. **Simule** e procure saltos.
3. **Mexa na alavanca certa,** da mais justa para a mais bruta: quantos atacam juntos, tempo de aviso, espaço, intervalo, dano, vida. Vida demais só cansa.
4. **Suba em dentes de serra.** Pico, alívio, pico um pouco maior.
5. **Teste com pessoas** e troque os perfis do script pelos números reais.
6. **Ofereça opções** em vez de um "fácil" que ofende: menos dano recebido, mais tempo de reação, checkpoint extra.

## Script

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

O modelo é simples: chance de esquiva, precisão, dano por segundo e fila de atacantes. Não conhece espaço, item nem pânico. Use para comparar versões, não como previsão exata.

## Ajuste automático

Funciona quando é invisível e ajuda pouco: mais cura depois de três mortes, menos atacantes juntos. Não faça o inimigo ficar mais forte porque a pessoa jogou bem. Quem descobre se sente punido.

## Verifique

- Nenhum salto acima de 35 pontos entre encontros seguidos no perfil médio.
- O iniciante chega pelo menos ao meio da fase.
- O teste com pessoas ficou a menos de 15 pontos da simulação. Se não, corrija os perfis.

## Armadilhas

- **Testar só com a equipe.**
- **Aumentar a vida do inimigo** para "dificultar". Aumenta a duração, não o desafio.
- **Morte sem lição:** o jogador precisa saber o que faria diferente.
- **Dificuldade que apaga conteúdo.** Quem escolhe fácil também quer ver o fim.

## Skills vizinhas

`enemy-ai` define a fila de ataque. `game-telemetry` traz os números reais. `accessibility` amplia as opções.
