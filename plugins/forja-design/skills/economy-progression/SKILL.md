---
name: economy-progression
description: Projeta moedas, preços, níveis e desbloqueios com simulação do tempo entre recompensas, sem muro no meio nem dinheiro sobrando no fim. Use em RPG, roguelike, idle, loja e upgrades, quando a progressão é lenta ou acaba cedo, ou quando pedirem "economia do jogo", "XP", "upgrade", "loja" ou "monetização".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Economy and progression

Progressão é o ritmo das horas, como o ciclo é o ritmo dos segundos. O jogador precisa sempre ter um objetivo perto, um médio e um longe. A conta que importa não é quanto custa a espada, é quantos minutos faltam para a próxima coisa boa.

## Quando usar

- Existe algo a acumular, comprar ou subir de nível.

**Não é esta skill:** a ação em si é chata (`core-loop`: número subindo não conserta); força de cada sala (`difficulty-balance`).

## Peça assim

> Projete a economia de **[roguelike de 6 horas]**: até 3 moedas, com uma função clara para cada. Primeira compra em **[2 min]**, uma recompensa relevante a cada **[5 a 10 min]** e nada que obrigue a repetir a mesma fase. Monte o JSON, rode `scripts/economia.py` com **[360]** minutos e corrija os avisos. Mostre a lista de compras no tempo.

## Como fazer

1. **Parta do tempo.** Quantas horas de jogo, quantas compras, quanto de espera entre elas.
2. **Liste entradas e saídas.** Toda moeda precisa de um ralo que continue interessante no fim.
3. **Faça os custos crescerem mais rápido que a renda,** mas pouco. Custo × 1,45 com renda × 1,18 segura o ritmo.
4. **Prefira opção a poder.** "Atira para trás" muda o jogo; "+5% de dano" muda a planilha.
5. **Desbloqueie o que ensina:** uma coisa nova quando a anterior já foi entendida.
6. **Simule, corrija, simule.**
7. **Separe habilidade de tempo.** Jogar bem acelera; jogar mal ainda avança.

## Script

```bash
python3 scripts/economia.py --exemplo > economia.json
python3 scripts/economia.py economia.json --minutos 120
```

O simulador compra sempre o mais barato, como faz a maioria. No exemplo que acompanha, ele acusa: tudo comprado aos 70 minutos e 70 mil moedas sem uso no fim. Faltam destinos na segunda metade.

Ele avisa quando a primeira compra demora mais de 5 min, quando há espera longa, quando há compras demais e sem valor, e quando sobra dinheiro.

## Monetização honesta

- Venda aparência, conteúdo e conveniência pequena. Não venda a cura do incômodo que você mesmo criou.
- Mostre o preço em dinheiro real, e as chances de qualquer sorteio. Há países e lojas que exigem isso, e alguns restringem caixas de recompensa.
- Nada de compra dirigida a criança, contagem regressiva falsa ou botão de recusar escondido.

A lei muda por país. Confirme antes de lançar.

## Verifique

- Primeira recompensa em até 5 minutos; nenhuma espera maior que 12% do jogo.
- Em qualquer minuto, o jogador sabe dizer o que quer comprar.
- Procure o ganho infinito: vender por mais do que custa, combinar bônus que multiplicam a si mesmos.
- Quem joga mal termina o jogo, mesmo que mais tarde.

## Armadilhas

- **Moeda demais.** Cada uma é um tutorial a mais.
- **Multiplicadores que se somam em cadeia** explodem no fim. Limite ou use soma.
- **Mudar preço depois do lançamento** sem compensar quem já pagou.
- **Obrigação diária** vira trabalho. A pessoa sai e não volta.

## Skills vizinhas

`save-system` guarda por identificador. `game-telemetry` confere o ritmo real. `core-loop` é o que se está recompensando.
