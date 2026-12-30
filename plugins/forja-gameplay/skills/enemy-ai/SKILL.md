---
name: enemy-ai
description: Cria inimigos que parecem espertos e são justos, com percepção gradual, aviso antes do golpe, vez de atacar em grupo e estados testados sem tela. Use quando o inimigo vê através da parede, ataca sem aviso, todos batem juntos, fica preso, ou quando pedirem "IA de inimigo", "patrulha", "behavior tree", "chefe" ou "NPC".
metadata:
  forja-origem: complementar
  forja-verificacao: script, unity
---

# Enemy AI

Bom inimigo não é o que vence, é o que o jogador entende. Ele precisa ser lido: "me viu", "vai bater", "me perdeu". Quase tudo que se elogia como inteligência é aviso claro e erro proposital.

## Quando usar

- Inimigos, guardas, animais, chefes, rivais.

**Não é esta skill:** achar o caminho (`recast-navigation`); números de dano (`combat-system`); quantos inimigos por sala (`difficulty-balance`).

## Peça assim

> Crie o inimigo **[guarda]** a partir do código desta skill para **[Unity com NavMesh]**: cone de visão de **[110°]** e **[12 m]**, com linha de visão; nota o jogador em **[0,6 s]**, mais rápido de perto; persegue até onde o viu pela última vez; procura por 4 s e desiste. Levar dano conta como ver quem bateu. Golpe com **[0,45 s]** de aviso e **[0,9 s]** de descanso, só acerta em um arco de **[120°]** à frente, e a direção trava quando o aviso começa. No máximo **[2]** atacam ao mesmo tempo, e quem morre, some ou fica atordoado devolve a vez. Teste sem tela: costas, parede, desistência, rolar para trás durante o aviso e matar inimigos no meio do aviso.

## Como fazer

1. **Descreva em uma frase** o que o inimigo obriga o jogador a fazer. "O escudeiro obriga a dar a volta." Sem frase, ele é só vida extra.
2. **Percepção acumula.** Um medidor sobe enquanto vê e desce devagar. Mostre-o com som ou ícone. Levar dano enche o medidor e conta como ver quem bateu: atingido pelas costas, ele vai até o lugar do tiro.
3. **Persiga a última posição vista,** não a posição real. É o que permite despistar.
4. **Avise sempre antes do golpe:** pose, som e luz, por 0,4 a 0,6 s. Ataque forte, mais tempo. Vire para o jogador antes do aviso e trave a direção até o fim do golpe.
5. **Acerte por direção, não só por distância.** Quem rolou para as costas durante o aviso leu o golpe e merece escapar.
6. **Dê a janela de resposta** depois do golpe.
7. **Faça fila para atacar.** Os outros cercam, ameaçam, trocam de lugar. Todo jeito de sair do ataque (acertar, morrer, atordoar, sumir da cena) devolve a vez.
8. **Escolha a estrutura pelo tamanho:** máquina de estados até uns 8 estados; árvore de comportamento acima disso; pontuação por utilidade quando há muitas opções parecidas.
9. **Pense 5 a 10 vezes por segundo,** em quadros alternados. Mova todo quadro.

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Navegador (three.js, Canvas) | [scripts/inimigo.mjs](scripts/inimigo.mjs), explicado abaixo | executado |
| Unity, com NavMesh | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |
| Outra | porte as duas classes de [scripts/inimigo.mjs](scripts/inimigo.mjs): são conta pura | a conta, executada; a ligação com a engine, não executada aqui |

### Navegador (testado em `scripts/inimigo.mjs`)

[scripts/inimigo.mjs](scripts/inimigo.mjs) traz `Inimigo` e `Vez`, sem depender de engine. Um grupo com a vez compartilhada, ligado à engine:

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

O teste confere os números de `AJUSTE` pelo comportamento: notar em 0,6 s a 10 m e em 0,38 s a 5 m, visão de 110° e 12 m, 0,45 s de aviso e 0,9 s de descanso. Confere também que ele não nota na hora, não vê pelas costas nem pela parede, desiste e nunca bate sem aviso. Durante o aviso, quem sai 58° para o lado leva o golpe, e quem sai 62° ou vai para as costas escapa. No grupo, só 2 atacam juntos, mesmo quando dois param por 1 s no meio do aviso e voltam, e os 2 últimos seguem atacando depois que os outros 4 morrem ou somem.

## Chefes

Três fases, cada uma com 2 a 4 golpes já ensinados e uma combinação nova. Mostre cada golpe isolado antes de combinar. A última fase é mais curta, não mais longa.

## Verifique

- Mostre um vídeo sem som para alguém: a pessoa sabe dizer quando o inimigo a viu e quando vai bater.
- Cada golpe pode ser evitado por quem o vê pela segunda vez.
- Atire nele pelas costas, a 8 m, e se esconda: ele vai até o lugar do tiro, procura e desiste.
- Mate inimigos durante o aviso, um atrás do outro: o último ainda ataca.
- Deixe 20 inimigos rodando 10 minutos: nenhum preso.
- `node scripts/inimigo.mjs --teste` confere percepção, aviso, arco do golpe e fila de ataque. Mudou `AJUSTE`? Ele aponta cada número que ficou diferente do texto.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs enemy-ai` e `node bancada/csharp.mjs enemy-ai`.

## Armadilhas

- **Mira perfeita.** Erre o primeiro tiro de propósito e melhore aos poucos.
- **Ler o botão do jogador** para reagir parece trapaça. Atrase a reação em 0,2 s ou mais.
- **Grupo que para de atacar no meio da luta.** Alguém morreu com a vez na mão. Troque de estado só por `mudar()`, nunca por `estado = ...`.
- **Inimigo fora da tela atacando** sem som.
- **IA por modelo de linguagem em combate:** lenta e imprevisível. Guarde para conversa, com saída limitada e plano para quando falhar.

## Skills vizinhas

`recast-navigation` move. `combat-system` dá os números. `difficulty-balance` monta os encontros. `automated-playtest` enfrenta todos eles.
