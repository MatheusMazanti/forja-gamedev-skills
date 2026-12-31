---
name: vertical-slice
description: Planeja o projeto em marcos jogáveis, do protótipo cinza ao lançamento, com critério de corte e de parada em cada um. Use quando pedirem "roadmap", "cronograma", "por onde começo", "MVP" ou "vertical slice", ou quando o projeto tem muitos sistemas pela metade e nada jogável.
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento
---

# Vertical slice

Uma fatia vertical é um pedaço pequeno do jogo com tudo funcionando junto: mecânica, arte, som, interface. Ela responde o que dez sistemas pela metade não respondem: vale a pena fazer o resto? E mede quanto custa um minuto de jogo pronto.

## Quando usar

- Depois do brief, antes de produzir conteúdo.
- O projeto tem inventário, clima e diálogo, mas não dá para jogar 5 minutos.

**Não é esta skill:** decidir o que é o jogo (`game-brief`); organizar o trabalho do agente dentro de uma tarefa (`agent-build-loop`).

## Peça assim

> Com base no JOGO.md, monte o plano em 5 marcos jogáveis. Para cada um: o que dá para jogar no fim, o que está proibido de fazer nele, critério de aprovação que um estranho possa conferir e critério de corte. Tenho **[10 h]** por semana e **[6 meses]**. Mostre onde o prazo estoura e o que cortar primeiro.

## Os marcos

| Marco | No fim dá para | Proibido | Passa se |
|---|---|---|---|
| 1. Protótipo cinza | repetir a ação principal por 2 min em caixas | arte, menu, save | alguém pede para jogar de novo |
| 2. Ciclo completo | começar, vencer, perder e recomeçar | conteúdo extra | 5 pessoas entendem sem explicação |
| 3. Fatia vertical | jogar 3 a 5 min com qualidade final | sistemas novos | uma captura de tela parece um jogo à venda |
| 4. Conteúdo | jogar do início ao fim, com partes feias | mecânica nova | o jogo termina sem erro que bloqueia |
| 5. Acabamento | jogar a versão de loja | conteúdo novo | lista de erros graves vazia |

Se o jogo vai à venda, **a página da loja abre no marco 3**, assim que a fatia render imagens boas, e meses antes do lançamento. Os prazos estão em `steam-release`.

## Como fazer

1. **Faça o arriscado primeiro.** Se a graça depende de física de neve, o protótipo é a física de neve.
2. **Meça o custo na fatia, em duas contas.** Separe as horas que não se repetem (primeiro personagem, shaders, interface, ferramentas) das que cada minuto novo cobra (cenário, inimigos, falas). Some o que falta de cada uma, como no exemplo abaixo. Se não couber, corte agora.
3. **Reserve metade do prazo** para os marcos 4 e 5. Do que restar depois da fatia, separe um quarto só para o 5, antes de contar conteúdo: quase todo projeto subestima acabamento. As duas frações são ponto de partida.
4. **Tenha sempre um build jogável.** Todo dia termina com o jogo abrindo.
5. **Defina a ordem de corte antes da crise:** o que sai primeiro, segundo e terceiro.
6. **Pare de verdade** quando o critério reprovar duas vezes. Mude a ideia, não o critério.

## A conta do prazo

`horas que faltam = custo único que falta + horas por minuto × minutos que faltam + acabamento`

Exemplo com números inventados: jogo de 40 minutos, fatia de 4 minutos que custou 120 h.

| | Gasto na fatia | Falta |
|---|---|---|
| Custo único | 80 h | 60 h (chefe, save, opções) |
| Conteúdo | 40 h, ou 10 h por minuto | 36 min × 10 h = 360 h |

São 420 h, ainda sem acabamento. Restam 6 meses a 10 h por semana, ou 260 h, e um quarto delas (65 h) fica para o acabamento. Das outras 195 h, 60 h são custo único. Sobram 135 h para conteúdo: 13 minutos novos. O jogo cabe com 17 minutos, não com 40.

Dividir as 120 h por 4 minutos e multiplicar por 40 daria 1.200 h. Essa conta cobra o primeiro personagem e os shaders de novo a cada minuto, e faz cortar jogo à toa.

## Modelo: PLANO.md

```markdown
## Marco 3: fatia vertical (até 15/03)
Jogável: 1 pista, 1 carro, 3 rivais, chuva, vitória e derrota.
Não fazer: segunda pista, garagem, online.
Aprovação: 5 pessoas jogam 5 min; pelo menos 3 jogam de novo sem eu pedir.
Custo medido: __ h únicas + __ h de conteúdo para 4 min prontos.
Falta: __ h únicas + __ h por minuto × __ min + __ h de acabamento = __ h. Tenho __ h.
Corte, em ordem: rivais 3→2, chuva, dano visual.
```

## Verifique

- Cada marco termina em algo que se joga, não em "sistema X pronto".
- O critério de aprovação pode ser respondido com sim ou não por alguém de fora.
- A soma do que falta em custo único, conteúdo e acabamento cabe no prazo. Se o acabamento está em zero, a conta está errada.

## Armadilhas

- **Fatia fina demais:** arte final em mecânica não testada. Volte ao marco 1.
- **IA gera sistemas rápido,** e o projeto vira 20 sistemas sem jogo. A lista "proibido" existe por isso.
- **Somar conteúdo para salvar mecânica fraca.** Mais fases de um jogo sem graça são mais jogo sem graça.

## Skills vizinhas

`game-brief` alimenta o plano. `human-playtest` aplica os critérios. `steam-release` traz os prazos da loja: abra no marco 3.
