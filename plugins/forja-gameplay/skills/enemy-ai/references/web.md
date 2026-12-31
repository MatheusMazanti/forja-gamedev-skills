# Enemy AI na web

**Prova:** executado em Node, em `scripts/inimigo.mjs --teste`: percepção gradual, costas e parede respeitadas, golpe com aviso e direção, no máximo 2 atacando, e a vez volta quando alguém morre, some ou fica atordoado.

Serve para three.js, Canvas, Phaser e PixiJS: é conta pura, em metros, no plano X e Z.

## O grupo (testado em `scripts/inimigo.mjs`)

[scripts/inimigo.mjs](../scripts/inimigo.mjs) traz `Inimigo` e `Vez`, sem depender de engine. Um grupo com a vez compartilhada, ligado à engine:

```js scripts/inimigo.mjs#grupo
export function criarGrupo(postos, maximo = 2, ajuste = AJUSTE) {
  const vez = new Vez(maximo);                               // uma só para o grupo inteiro
  return postos.map(([x, z]) => new Inimigo(x, z, vez, ajuste));
}
export function quadro(grupo, jogador, engine, dt) {
  for (const i of grupo) {
    if (engine.vida(i) <= 0) i.morrer();                     // devolve a vez de atacar
    i.passo(jogador, engine.temParede(i, jogador), dt);      // a engine só faz o raio e desenha o estado
    if (i.estado === 'aviso') engine.animar(i, 'preparo');
  }
}
```

- **Outros números:** `criarGrupo(postos, 2, { ...AJUSTE, visao: 15 })` cria um grupo que enxerga até 15 m. O resto continua como na tabela `AJUSTE` do arquivo.
- **Dano:** chame `ferir({ x, z })` em todo golpe que ele levar, com a posição de quem bateu. Ele persegue, procura ali e desiste. Não interrompe o golpe dele: para isso, chame `atordoar(segundos)` logo depois.
- **Morte:** `morrer()` devolve a vez no mesmo passo e cancela o golpe. `atordoar(segundos)` faz o mesmo e depois ele volta a perseguir.
- **Sumiço:** se o inimigo é apagado da cena sem chamar `morrer()`, a vez dele vence depois de 0,5 s sem `passo()`, e vai para quem está esperando. Se ele só estava parado (fora da tela, congelado) e volta no meio do aviso, larga o golpe e pede a vez de novo. Se você chama `passo()` com intervalo maior que esse, aumente a validade com `new Vez(2, 1)`, senão a vez vence entre dois passos e nenhum golpe termina.
- **Facilidade do golpe:** medido com o jogador andando em círculo a 1,5 m do inimigo, a 2 m/s ele leva todos os golpes e a 3 m/s não leva nenhum. Se ficar fácil, alargue `arco` (é o cosseno da metade do arco: 90° para cada lado é 0) ou deixe o inimigo virar na primeira metade do aviso.

## O que o teste confere

O teste confere os números de `AJUSTE` pelo comportamento: notar em 0,6 s a 10 m e em 0,38 s a 5 m, visão de 110° e 12 m, 0,45 s de aviso e 0,9 s de descanso. Confere também que ele não nota na hora, não vê pelas costas nem pela parede, desiste e nunca bate sem aviso. Durante o aviso, quem sai 58° para o lado leva o golpe, e quem sai 62° ou vai para as costas escapa. No grupo, só 2 atacam juntos, mesmo quando dois param por 1 s no meio do aviso e voltam, e os 2 últimos seguem atacando depois que os outros 4 morrem ou somem.

## Conferir

`node scripts/inimigo.mjs --teste` passa. Mudou `AJUSTE`? Ele aponta cada número que ficou diferente do texto.
