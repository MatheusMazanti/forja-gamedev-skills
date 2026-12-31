---
name: game-brief
description: Transforma uma ideia solta de jogo em um documento de uma página com fantasia, ciclo, pilares, escopo e o que fica de fora. Use no começo de qualquer projeto, quando disserem "quero fazer um jogo de", "tive uma ideia", "me ajuda a planejar", ou quando o projeto cresce sem direção. Produz o arquivo JOGO.md.
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento
---

# Game brief

Uma IA pronta para ajudar aceita qualquer ideia e constrói em qualquer direção. O brief existe para dizer não: ele fixa o que o jogo é em uma página, e cada pedido futuro é comparado com ele.

## Quando usar

- Antes da primeira linha de código.
- Quando duas pessoas da equipe descrevem jogos diferentes.

**Não é esta skill:** detalhar a mecânica principal (`core-loop`); dividir o trabalho em etapas (`vertical-slice`); escolher a engine (`engine-choice`).

## Peça assim

> Quero fazer **[um jogo de rali na neve em que o carro quebra aos poucos]**. Faça no máximo **[5]** perguntas, só as que mudam o jogo. Depois escreva o JOGO.md em uma página, com 3 pilares, o ciclo em uma frase, 3 referências com o que copiar de cada uma e uma lista do que NÃO vamos fazer. Diga qual é a maior dúvida e o teste mais barato para respondê-la.

## Como fazer

1. **Pergunte pouco e pergunte o que decide:** o que a pessoa quer que o jogador sinta, quanto tempo e gente existem, onde vai rodar, e qual jogo ela gostaria de ter feito.
2. **Escreva a fantasia em uma frase com verbo:** "você salva um carro morrendo até a chegada". "Um jogo de corrida imersivo" não é fantasia.
3. **Escolha 3 pilares que sirvam para recusar ideias.** "Divertido" não recusa nada. "Toda batida deixa marca" recusa checkpoint que conserta o carro.
4. **Defina o tamanho em números:** duração, fases, inimigos, telas, idiomas.
5. **Corte pela metade.** Depois confira se a fantasia sobrevive. Quase sempre sobrevive.
6. **Nomeie o maior risco** e o protótipo que o testa em menos de uma semana.
7. **Escreva a lista do que fica fora.** É a parte mais consultada depois.

## Modelo: JOGO.md

```markdown
# <Nome provisório>
**Fantasia:** você <verbo> <o quê> <com qual tensão>.
**Público e plataforma:** <quem>, em <onde>, em sessões de <N> minutos.
**Ciclo:** <ação> → <consequência> → <escolha> → repete a cada <N> segundos.

## Pilares
1. <regra que recusa ideias>. Recusa, por exemplo: <ideia boa que não entra>.
2. ...
3. ...

## Referências
- <Jogo>: copiar <mecânica ou sensação específica>. Não copiar <...>.

## Tamanho
<fases> fases, <inimigos> tipos de inimigo, <horas> h de jogo, <pessoas> pessoas, <meses> meses.

## Fora do jogo
- <multiplayer, mundo aberto, criação de personagem...>

## Maior dúvida
<o que pode tornar o jogo ruim>. Teste: <protótipo>, até <data>. Desistimos se <sinal concreto>.
```

## Exemplo de pilar que funciona

| Fraco | Forte |
|---|---|
| "História envolvente" | "Nenhum texto com o jogo parado" |
| "Combate estratégico" | "Todo inimigo pode ser vencido sem levar dano" |
| "Visual bonito" | "O jogador é sempre o ponto mais claro da tela" |

## Verifique

- Cabe em uma página e uma pessoa de fora entende em 1 minuto.
- Pegue três ideias atraentes e teste contra os pilares. Pelo menos uma precisa ser recusada.
- O tamanho cabe no prazo com folga de metade.
- O sinal de desistência é concreto e tem data.

## Armadilhas

- **Documento de 40 páginas antes do protótipo.** Ninguém lê, e a primeira partida muda tudo.
- **"É tipo X misturado com Y"** sem dizer o que sobra de cada um.
- **Escopo de estúdio com equipe de uma pessoa.** IA acelera o código, mas não acelera decidir, testar e polir.

## Skills vizinhas

`core-loop` aprofunda o ciclo. `vertical-slice` vira plano. `project-memory` mantém o brief à vista do agente. `genre-recipes` dá o recorte da primeira versão quando o gênero já está claro.
