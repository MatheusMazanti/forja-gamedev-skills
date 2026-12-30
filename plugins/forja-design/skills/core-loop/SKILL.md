---
name: core-loop
description: Projeta e testa o ciclo principal do jogo (agir, ver consequência, decidir, repetir) antes de gastar com arte e conteúdo. Use quando o jogo "não é divertido", "falta alguma coisa", a pessoa para de jogar em 3 minutos, ou quando pedirem "core loop", "mecânica principal", "game design" ou "o que faz o jogador voltar".
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento, script
---

# Core loop

É o que o jogador faz de novo, e de novo, durante a maior parte do tempo. Se 30 segundos em caixas cinza não seguram ninguém, nenhuma fase, história ou loja resolve. É também a parte em que a IA menos ajuda: ela constrói qualquer ciclo com a mesma facilidade, e só jogar diz qual presta.

## Quando usar

- Antes de qualquer conteúdo.
- O jogo tem muitas partes e nenhuma vontade de "só mais uma".

**Não é esta skill:** a ação existe e só falta peso (`game-feel`); a recompensa de longo prazo (`economy-progression`); a ideia ainda está solta (`game-brief`).

## Peça assim

> Descreva o ciclo de **[jogo]** em 4 passos com verbo, com a duração de cada um. Aponte onde está a decisão interessante e qual é a escolha errada tentadora. Depois monte **[3]** variações jogáveis em caixas cinza, cada uma com no máximo **[200]** linhas, mudando uma regra só. Eu jogo as três e escolho. Não acrescente menu, som nem progressão.

## Como fazer

1. **Escreva o ciclo com verbos e segundos:** mirar (1 s) → atirar (0,2 s) → recuar sem munição (2 s) → escolher entre recarregar e correr.
2. **Ache a decisão.** Precisa haver pelo menos duas opções boas, dependendo da situação. Se há sempre uma melhor, é tarefa, não jogo. O script abaixo faz essa conta.
3. **Encaixe três ritmos:** segundos (a ação), minutos (a fase, a luta) e horas (o que muda para sempre).
4. **Faça o risco aumentar a recompensa.** Coletar perto do perigo vale mais.
5. **Deixe a consequência visível em menos de 1 segundo.**
6. **Prototipe variações,** não uma versão. Mude uma regra por vez.
7. **Teste com a pergunta certa:** pare a pessoa aos 2 minutos e diga que acabou. Ela pede mais?

## Perguntas que revelam o defeito

| Pergunta | Se a resposta for ruim |
|---|---|
| O que o jogador decide nos próximos 5 segundos? | falta escolha: tire informação ou recurso |
| O que ele perde ao errar? | falta tensão: crie um custo |
| A vigésima vez é diferente da primeira? | falta variação: combine elementos, não some |
| Um jogador bom joga diferente de um ruim, ou só mais rápido? | falta profundidade |
| Dá para explicar em uma frase? | há regra demais |

## Exemplo: rali que se desgasta

- Ciclo: acelerar → bater de leve → perder desempenho → decidir entre poupar o carro ou o tempo.
- Decisão: cortar pela pedra economiza 3 s e custa a suspensão.
- Variações: (a) dano só visual; (b) dano muda a direção; (c) reparo custa tempo parado. A (b) e a (c) mudam o jeito de dirigir, e a (a) não muda nada.

## Script

Anote quanto cada escolha rende em cada situação, na mesma unidade e já com o custo que vem depois. Os números saem do protótipo: jogue ou simule cada caso.

```bash
python3 scripts/dominancia.py --exemplo > escolhas.json
python3 scripts/dominancia.py escolhas.json
```

O exemplo é a variação (b), em segundos ganhos, com números inventados. Com o carro inteiro, cortar pela pedra rende 2: os 3 s da linha reta menos 1 s de direção pior depois. Com a suspensão gasta, rende −2. A saída:

```text
sempre 'cortar pela pedra': 4
sempre 'contornar': 0
escolhendo conforme a situação: 6  (decidir vale 2)
```

Na variação (a) a pedra não custa nada. Troque os dois valores por 3 e o script sai com erro: `tarefa, não decisão: 'cortar pela pedra' é a melhor em toda situação`. Ele também aponta a opção que nunca é a melhor.

A conta não mede diversão. Ela só elimina a falsa escolha antes de você gastar um teste com pessoas.

## Verifique

- `scripts/dominancia.py` passa nas escolhas principais, com valores tirados do protótipo.
- Pelo menos 3 de 5 pessoas jogam de novo sem ninguém pedir.
- Duas pessoas jogam de jeitos diferentes e as duas vão bem.
- Ao tirar qualquer regra, algo piora. Se nada piora, a regra sobra.

## Armadilhas

- **"Vai ficar bom com a arte."** Não vai.
- **Somar sistemas** para compensar ciclo fraco: craft, pets e missões diárias em volta de nada.
- **Perguntar "você gostou?"** Observe se a pessoa volta a jogar.

## Skills vizinhas

`game-feel` depois que o ciclo segura. `human-playtest` ensina a observar. `vertical-slice` proíbe conteúdo antes disto. `automated-playtest` joga milhares de partidas e ajuda a medir quanto cada escolha rende.
