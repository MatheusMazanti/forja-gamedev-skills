# Puzzle

**A pergunta do protótipo:** quando a solução aparece, a pessoa diz "claro!", ou só suspira de alívio?

**O erro típico:** provar que a fase tem solução e parar aí. O que importa é o contrário: a fase tem solução **sem** a ideia que ela quer ensinar? Se tem, ela não ensina nada, e a pessoa chega à fase seguinte sem saber a regra.

## O que o jogador sente quando funciona

Primeiro, "é impossível". Depois, uma suposição sua cai, e a fase vira óbvia. O prazer está na suposição que caiu, e não no número de passos.

## A primeira versão jogável

- 1 mecânica e 8 fases: 2 apresentam, 3 desenvolvem, 2 viram a regra do avesso, 1 combina tudo.
- Desfazer sem limite e reiniciar em um botão, desde a primeira fase.
- **Fora:** segunda mecânica, tempo, estrelas, história, gerador e editor para o jogador.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Estado e regra, sem tela | uma jogada recebe um estado e devolve outro | `game-architecture` |
| 2 | Desfazer | é uma pilha de estados, e não a jogada ao contrário | esta ficha |
| 3 | Resolvedor | responde em menos de 1 s por fase | esta ficha |
| 4 | Fases em texto | você escreve uma no editor em 1 min | `tilemaps` |
| 5 | Entrada que não perde toque | três toques rápidos valem três jogadas, com a animação correndo atrás | `input-handling` |
| 6 | Ordem das fases | cada uma muda uma coisa só | `onboarding-tutorial`, `level-design` |
| 7 | Resposta de cada jogada | a jogada errada também tem som, sem castigo | `game-feel` |

## Dados do jogo

O estado guarda só o que muda (posição de quem joga, caixas, buracos). O cenário fica fora, e por isso cabem mil passos de desfazer na memória. De `scripts/progresso.mjs`, com um puzzle de empurrar caixa em buraco:

```js scripts/progresso.mjs#fase
/** Fase em texto: @ jogador, # parede, $ caixa, o buraco, > saída. A caixa tapa o buraco. regras.empurra = false desliga a mecânica nova. */
export function lerFase(texto, regras = { empurra: true }) {
  const mapa = texto.trim().split('\n'), onde = (c) => mapa.flatMap((l, y) => [...l].flatMap((v, x) => (v === c ? [`${x},${y}`] : [])));
  const [saida] = onde('>'), inicial = { eu: onde('@')[0], caixas: onde('$'), buracos: onde('o') };
  const jogadas = (e) => Object.entries({ cima: [0, -1], baixo: [0, 1], esquerda: [-1, 0], direita: [1, 0] }).flatMap(([nome, [dx, dy]]) => {
    const [x, y] = e.eu.split(',').map(Number), a = `${x + dx},${y + dy}`, b = `${x + 2 * dx},${y + 2 * dy}`;
    const parede = (p) => { const [i, j] = p.split(','); return (mapa[j]?.[i] ?? '#') === '#'; };
    if (parede(a) || e.buracos.includes(a)) return [];
    if (!e.caixas.includes(a)) return [[nome, { ...e, eu: a }]];
    if (!regras.empurra || parede(b) || e.caixas.includes(b)) return [];
    const outras = e.caixas.filter((c) => c !== a), tapou = e.buracos.includes(b);
    return [[nome, { eu: a, caixas: tapou ? outras : [...outras, b].sort(), buracos: e.buracos.filter((c) => c !== b) }]];
  });
  return { inicial, jogadas, fim: (e) => e.eu === saida };
}

/** resolve: jogadas da solução mais curta, ou null. becos: em quantos dos estados a pessoa já perdeu sem saber. */
export function avaliarFase({ inicial, jogadas, fim }) {
  const nos = explorar(inicial, (e) => (fim(e) ? [] : jogadas(e))), venceu = [...nos.values()].find((n) => fim(n.estado));
  return { resolve: venceu ? caminho(nos, venceu) : null, estados: nos.size, becos: becos(nos, fim).length };
}
```

`explorar` e `becos` estão no mesmo arquivo e servem para qualquer regra: troque só `inicial`, `jogadas` e `fim`. Mantenha as listas em ordem (`sort`), senão o mesmo estado conta como dois.

## Números de partida

- **A fase ensina?** Rode `avaliarFase` com a mecânica e com ela desligada. No teste do script, a fase que ensina se resolve em 4 jogadas empurrando e não se resolve sem empurrar. A que não ensina tem uma volta por baixo: 6 jogadas, sem tocar na caixa.
- **Jogadas não medem dificuldade.** Corredor comprido tem muitas e nenhuma ideia. Conte as suposições que a pessoa precisa abandonar: uma por fase, duas nas últimas (ponto de partida).
- **Becos:** se de muitos estados já não há saída, a pessoa insiste em algo perdido. Ou mostre que perdeu, ou mude a fase.
- **Tempo:** 1 a 5 min por fase para quem é novo (ponto de partida). Acima de 10, falta uma fase antes.

## O que mata em projeto pequeno

- **Segunda mecânica antes de esgotar a primeira.** Se a primeira não rende 8 fases, ela é fraca.
- **Fases por gerador.** O resolvedor garante que dá para resolver. Que a fase tenha uma ideia, não.
- **Solução de tentativa:** quando apertar tudo resolve, a pessoa não pensa. Poucas jogadas possíveis por estado são tão ruins quanto muitas.

## Teste sozinho

- Todo dia, o resolvedor em todas as fases: resolve com a regra, não resolve sem ela, e nenhuma ficou mais curta que ontem. Fase que encurtou ganhou um furo.
- Guarde a solução de cada fase e reproduza no jogo de verdade, em `automated-playtest`: pega a diferença entre o resolvedor e a engine.
- `difficulty-balance` não ajuda aqui. Quem mede a ideia é gente: `human-playtest`, em silêncio.
