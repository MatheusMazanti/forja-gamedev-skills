---
name: human-playtest
description: Organiza teste com pessoas de verdade, com roteiro, o que observar, perguntas que não induzem e como transformar o que se viu em mudanças. Use quando o jogo já dá para jogar e é preciso saber se é bom, quando chegou feedback contraditório, ou quando pedirem "playtest", "feedback", "testar com jogadores" ou "beta".
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento
---

# Human playtest

Nenhum bot diz se o jogo é bom, e nenhuma IA também. Uma pessoa em silêncio, jogando pela primeira vez, ensina mais em 10 minutos do que uma semana de discussão. O difícil é ficar calado e anotar o que ela faz, não o que ela diz.

## Quando usar

- Assim que o ciclo principal funciona, ainda em caixas cinza.
- Ao fim de cada marco, com pessoas novas.

**Não é esta skill:** caçar travamento (`automated-playtest`); números de muita gente (`game-telemetry`).

## Peça assim

> Prepare o teste de **[fatia vertical]** com **[5]** pessoas que gostam de **[jogos de corrida]** e não conhecem o projeto. Uma pergunta principal: **[elas entendem que bater estraga o carro?]**. Escreva o roteiro de 20 minutos, a folha de observação e 5 perguntas que não induzam. Depois eu te mando as anotações, e você separa em fato, interpretação e sugestão, e propõe no máximo 3 mudanças.

## Como fazer

1. **Uma pergunta por rodada.** "O que acharam?" não é pergunta.
2. **Cinco pessoas por rodada** revelam a maioria dos tropeços grandes. Conserte e chame outras cinco.
3. **Não explique nada.** Diga: "não estou testando você; se travar, o defeito é meu. Pense em voz alta".
4. **Observe com relógio:** onde parou, onde sorriu, onde soltou o controle, o que tentou e não funcionou.
5. **Interrompa cedo:** "acabou o tempo". Quem pede mais cinco minutos respondeu à pergunta mais importante.
6. **Pergunte depois,** com pergunta aberta.
7. **Procure repetição.** Uma pessoa é opinião; três no mesmo ponto é defeito.
8. **Trate sugestão como sintoma.** "Precisa de mapa" quer dizer "me perdi". A solução é sua.

## Perguntas

| Evite | Prefira |
|---|---|
| "Gostou?" | "O que você contaria para um amigo?" |
| "Estava difícil?" | "O que aconteceu na última vez que você morreu?" |
| "Entendeu o tutorial?" | "Como se faz para reparar o carro?" |
| "Compraria?" | "Que jogo você jogaria hoje no lugar deste?" |

## Folha de observação

```markdown
Pessoa 3 · joga corrida toda semana · 14/01
| Min | O que fez | Rosto ou fala | Etapa |
|---|---|---|---|
| 0:40 | tentou frear com espaço | "ué" | largada |
| 3:10 | bateu de propósito para ver | riu | curva 2 |
Parou em: 11 min, por vontade própria. Pediu para continuar: não.
```

## Verifique

- Ninguém da equipe falou durante o teste.
- O relatório separa o que aconteceu do que você acha.
- Cada mudança aponta para pelo menos duas observações.
- A rodada seguinte confere se a mudança resolveu.

## Armadilhas

- **Amigos e família** elogiam. Use pessoas que não têm medo de magoar.
- **Defender o jogo** na conversa encerra o aprendizado.
- **Atender todo pedido:** o jogo vira a média de cinco opiniões. Volte aos pilares do `game-brief`.
- **Gravar pessoas** exige permissão. Com menores, a dos responsáveis.

## Skills vizinhas

`core-loop` e `onboarding-tutorial` são os primeiros a testar. `vertical-slice` define os critérios. `game-telemetry` confirma em escala.
