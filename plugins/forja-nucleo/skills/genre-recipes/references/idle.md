# Idle

**A pergunta do protótipo:** ao abrir o jogo no dia seguinte, a pessoa tem uma decisão a tomar, ou só um número maior para olhar?

**O erro típico:** somar renda em um temporizador. Aba em segundo plano e celular bloqueado param ou atrasam o temporizador. Quem volta depois de 8 horas recebe quase nada; ou, se o jogo tenta compensar, ele trava refazendo 28.800 segundos. A renda é conta de tempo decorrido, não laço.

## O que o jogador sente quando funciona

Impaciência boa: falta pouco para a próxima coisa. E, ao reiniciar tudo, o susto de refazer em minutos o que levou horas.

## A primeira versão jogável

- 4 geradores, 1 marco (25 unidades dobram a renda), renda fora do jogo com teto e 1 reinício com bônus. Primeira compra em até 15 s, primeiro reinício em até 2 horas.
- Tudo em uma tela, com texto e botões. A pergunta se responde sem arte.
- **Fora:** eventos, conquistas, minijogo, segunda moeda, anúncio e missão diária.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Curva em JSON | `idle.mjs` diz a hora de reiniciar | esta ficha |
| 2 | Renda por tempo decorrido | 1 h fechado rende igual a 1 h aberto sem comprar | esta ficha |
| 3 | Save com a hora em que saiu | fechar na força não perde mais de 30 s | `save-system` |
| 4 | Botões de 1, 10 e máximo | mostram preço e o que muda na renda | `game-ui` |
| 5 | Número curto (1,2 mi) | não treme nem muda de largura a cada quadro | `hud-ux`, `localization` |
| 6 | Reinício | a tela diz quanto a próxima corrida acelera, antes de confirmar | `economy-progression` |

## Dados do jogo

```json
{ "saldo": 812.5, "total": 40210, "renda": 96.2, "visto": 1798646400000,
  "tem": { "horta": 31, "moinho": 12 }, "pontos": 4 }
```

Esse é o save. O `idle.mjs` lê a curva (custo, crescimento, renda, marcos e prestígio), que é o arquivo do jogo e sai com `node scripts/idle.mjs --exemplo`.

`total` é o que se ganhou na corrida, e não o saldo: é dele que saem os pontos, senão gastar pune. As duas contas que mais saem erradas, de `scripts/idle.mjs`:

```js scripts/idle.mjs#compra
/** Preço de n unidades de uma vez, para quem já tem algumas. Sem laço: comprar 1.000 custa o mesmo que comprar 1. */
export const custoDe = (g, tem, n = 1) => g.custo * g.cresce ** tem * (g.cresce === 1 ? n : (g.cresce ** n - 1) / (g.cresce - 1));

/** Quantas cabem no saldo: é o botão "comprar máximo". O logaritmo erra por um perto da borda, e o ajuste conserta. */
export function maximo(g, tem, saldo) {
  let n = Math.floor(g.cresce === 1 ? saldo / g.custo : Math.log(1 + (saldo * (g.cresce - 1)) / (g.custo * g.cresce ** tem)) / Math.log(g.cresce));
  for (let i = 0; i < 2 && custoDe(g, tem, n + 1) <= saldo; i++) n++; // duas voltas bastam. Sem o limite, um saldo acima de 2^53 trava o jogo: n + 1 passa a ser n
  for (let i = 0; i < 2 && n > 0 && custoDe(g, tem, n) > saldo; i++) n--;
  return n;
}
```

```js scripts/idle.mjs#fora
/** O que rendeu com o jogo fechado. estado.visto e agora são Date.now(). Uma conta só, e não um laço de segundos. */
export function enquantoFora(estado, agora, teto = 8 * 3600) {
  const passou = Math.max(0, (agora - estado.visto) / 1000); // relógio do aparelho voltou para trás: rende zero, nunca negativo
  const conta = Math.min(passou, teto), ganho = estado.renda * conta;
  return { estado: { ...estado, saldo: estado.saldo + ganho, total: estado.total + ganho, visto: agora }, ganho, cortado: passou - conta }; // mostre os dois: o ganho e o que o teto cortou
}
```

## Números de partida

- **Custo × 1,15 por unidade:** o preço dobra a cada 5 unidades (`log 2 ÷ log 1,15 = 4,96`), e a renda só soma. Por isso todo gerador cansa, e quem segura o ritmo são gerador novo, marco e reinício. No exemplo, a maior espera entre compras vai de 151 s na segunda meia hora para 694 s na sexta.
- **Pontos = (total ÷ divisor) ^ expoente.** O expoente decide se há hora de reiniciar. Medido no exemplo, em 180 minutos:

| Expoente | Melhor hora | A corrida seguinte leva |
|---|---|---|
| 0,3 | 35 min | 83% |
| 0,5 | 115 min | 38% |
| 0,7 | 175 min | 11% |
| 1 | 180 min | 2% |

Com 0,3, reiniciar parece castigo. Com 1, esperar sempre compensa mais. Comece em 0,5.

- **Teto fora do jogo:** 8 h (ponto de partida). Mostre quanto o teto cortou. Quem adianta o relógio do aparelho ganha essas horas: em jogo de uma pessoa, deixe; com placar, use a hora do servidor.

## O que mata em projeto pequeno

- **Conteúdo sem fim** para tapar a curva. O reinício reaproveita os mesmos geradores: é ele que cabe no seu prazo.
- **Bônus que multiplica bônus.** Some os da mesma origem antes de multiplicar.
- **Número acima de 9 quatrilhões** (`2^53`) deixa de guardar a unidade: comparar com `===` falha calado.

## Teste sozinho

- `node scripts/idle.mjs jogo.json --minutos 180` joga comprando o que se paga antes. Rode também com o dobro dos minutos.
- **Relógio:** voltar a hora do aparelho não pode tirar dinheiro, e abrir duas vezes não pode pagar duas.
- No jogo pronto, um bot de `automated-playtest` abre, compra e fecha em horas sorteadas. `conferir`: saldo nunca negativo, e `total` só desce ao reiniciar.
- Se as compras **multiplicam** a renda, em vez de somar, o simulador certo é `economia.py`, de `economy-progression`.
