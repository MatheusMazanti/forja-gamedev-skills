---
name: enemy-ai
description: Cria inimigos que parecem espertos e são justos, com percepção gradual, aviso antes do golpe, vez de atacar em grupo e estados testados sem tela. Use quando o inimigo vê através da parede, ataca sem aviso, todos batem juntos, fica preso, ou quando pedirem "IA de inimigo", "patrulha", "behavior tree", "chefe" ou "NPC".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Enemy AI

Bom inimigo não é o que vence, é o que o jogador entende. Ele precisa ser lido: "me viu", "vai bater", "me perdeu". Quase tudo que se elogia como inteligência é aviso claro e erro proposital.

## Quando usar

- Inimigos, guardas, animais, chefes, rivais.

**Não é esta skill:** achar o caminho (`recast-navigation`); números de dano (`combat-system`); quantos inimigos por sala (`difficulty-balance`).

## Peça assim

> Crie o inimigo **[guarda]** a partir de `scripts/inimigo.mjs`: cone de visão de **[110°]** e **[12 m]**, com linha de visão; nota o jogador em **[0,6 s]**, mais rápido de perto; persegue até onde o viu pela última vez; procura por 4 s e desiste. Golpe com **[0,45 s]** de aviso e **[0,9 s]** de descanso. No máximo **[2]** atacam ao mesmo tempo. Teste sem tela: costas, parede, desistência e vez do grupo.

## Como fazer

1. **Descreva em uma frase** o que o inimigo obriga o jogador a fazer. "O escudeiro obriga a dar a volta." Sem frase, ele é só vida extra.
2. **Percepção acumula.** Um medidor sobe enquanto vê e desce devagar. Mostre-o com som ou ícone.
3. **Persiga a última posição vista,** não a posição real. É o que permite despistar.
4. **Avise sempre antes do golpe:** pose, som e luz, por 0,4 a 0,6 s. Ataque forte, mais tempo.
5. **Dê a janela de resposta** depois do golpe.
6. **Faça fila para atacar.** Os outros cercam, ameaçam, trocam de lugar.
7. **Escolha a estrutura pelo tamanho:** máquina de estados até uns 8 estados; árvore de comportamento acima disso; pontuação por utilidade quando há muitas opções parecidas.
8. **Pense 5 a 10 vezes por segundo,** em quadros alternados. Mova todo quadro.

## Script

[scripts/inimigo.mjs](scripts/inimigo.mjs) traz `Inimigo` e `Vez`, sem depender de engine:

```js
const vez = new Vez(2);                      // compartilhada pelo grupo
const guarda = new Inimigo(0, 0, vez, { ...AJUSTE, visao: 15 });
guarda.passo(jogador, raioBateuEmParede, dt); // a engine só faz o raio e desenha o estado
if (guarda.estado === 'aviso') animar('preparo');
```

O teste confere que ele não nota na hora, não vê pelas costas nem pela parede, desiste, nunca bate sem aviso, e que de 6 inimigos só 2 atacam juntos.

## Chefes

Três fases, cada uma com 2 a 4 golpes já ensinados e uma combinação nova. Mostre cada golpe isolado antes de combinar. A última fase é mais curta, não mais longa.

## Verifique

- `node scripts/inimigo.mjs --teste` passa.
- Mostre um vídeo sem som para alguém: a pessoa sabe dizer quando o inimigo a viu e quando vai bater.
- Cada golpe pode ser evitado por quem o vê pela segunda vez.
- Deixe 20 inimigos rodando 10 minutos: nenhum preso.

## Armadilhas

- **Mira perfeita.** Erre o primeiro tiro de propósito e melhore aos poucos.
- **Ler o botão do jogador** para reagir parece trapaça. Atrase a reação em 0,2 s ou mais.
- **Inimigo fora da tela atacando** sem som.
- **IA por modelo de linguagem em combate:** lenta e imprevisível. Guarde para conversa, com saída limitada e plano para quando falhar.

## Skills vizinhas

`recast-navigation` move. `combat-system` dá os números. `difficulty-balance` monta os encontros. `automated-playtest` enfrenta todos eles.
