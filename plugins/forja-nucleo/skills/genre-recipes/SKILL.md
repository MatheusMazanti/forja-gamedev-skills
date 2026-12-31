---
name: genre-recipes
description: Dá a receita de cada gênero, com a primeira versão jogável, a ordem dos sistemas, os dados e o que costuma matar o projeto. Use quando pedirem "um jogo tipo Hollow Knight", "estilo Vampire Survivors", "roguelike", "tower defense", "idle", "jogo de cartas", ou uma mistura de dois gêneros.
metadata:
  forja-origem: complementar
  forja-verificacao: script, conhecimento
---

# Genre recipes

Cada gênero tem uma pergunta que decide se o jogo presta, e um sistema que quase todo mundo constrói cedo demais. As fichas dizem quais são. Elas levam até a primeira versão jogável, e não ao jogo inteiro: dali em diante, quem manda é o que o protótipo respondeu.

## Quando usar

- O pedido cita um jogo ou um gênero, e é preciso saber por onde começar e o que deixar de fora.
- O projeto tem muitos sistemas do gênero e nenhum é a graça dele.
- A ideia mistura dois gêneros.

**Não é esta skill:** a pessoa ainda não sabe que jogo quer (`game-brief`); prazo e marcos até o lançamento (`vertical-slice`); o ciclo já roda e não segura ninguém (`core-loop`); em que engine fazer (`engine-choice`).

## Peça assim

> Quero **[um jogo tipo Hollow Knight, de uma pessoa, em 3 meses]**. Diga em uma linha o que você entendeu do pedido, abra só a ficha de **[plataforma-e-metroidvania]** e monte a primeira versão jogável dela, com a lista do que fica de fora. Escreva os dados em JSON antes do código, rode o script da ficha e corrija o que ele acusar. Construa os sistemas na ordem, um por vez, em caixas cinza. Pare quando eu puder responder à pergunta do protótipo.

## Como fazer

1. **Traduza a referência em verbo.** "Tipo Hollow Knight" pode ser o mapa que se abre, a luta difícil ou o clima. São três jogos. Pergunte qual deles, uma vez só; sem resposta, siga pelo que a pessoa faz a cada 10 segundos.
2. **Ache o gênero pela ação, e não pelo tema.** Zumbi não é gênero. Correr deles enquanto a arma atira sozinha é `survivors`; juntar madeira antes que cheguem é `sobrevivencia-e-craft`.
3. **Abra uma ficha só,** na tabela abaixo. Com dois gêneros, leia antes a seção de misturas.
4. **Copie o recorte e a lista do que fica fora** para o plano do projeto. O que está fora só entra depois que a pergunta tiver resposta.
5. **Escreva os dados antes do código.** A ficha traz a forma mínima e diz qual arquivo o script dela lê. Quando houver script para ela, ele acha em um segundo o defeito que custaria uma semana: mapa com beco, onda impossível, receita em círculo.
6. **Construa na ordem da ficha.** Cada linha diz quando aquele sistema está pronto e qual skill abrir. Abra uma por vez.
7. **Responda à pergunta com gente jogando.** Se for "não", o próximo passo é `core-loop`, e não o sistema seguinte.

## Qual ficha abrir

| Gênero, e o que a pessoa costuma citar | A pergunta que o protótipo responde | Ficha |
|---|---|---|
| Plataforma, metroidvania (Celeste, Hollow Knight) | andar na sala vazia é gostoso? a habilidade lembra uma porta já vista? | [plataforma-e-metroidvania](references/plataforma-e-metroidvania.md) |
| Roguelike (Hades, Dead Cells) | quem morre recomeça na hora, e joga diferente? | [roguelike](references/roguelike.md) |
| Tower defense (Bloons, Kingdom Rush) | a pessoa hesita antes de colocar a torre? | [tower-defense](references/tower-defense.md) |
| Idle, clicker, tycoon (Cookie Clicker) | voltar no dia seguinte traz uma decisão? | [idle](references/idle.md) |
| Corrida (Trackmania, rali) | sozinha na pista, ela pede mais uma volta? | [corrida](references/corrida.md) |
| Puzzle (Sokoban, Baba Is You) | a solução arranca um "claro!"? | [puzzle](references/puzzle.md) |
| RPG por turnos (Dragon Quest, Pokémon) | na terceira luta igual, ainda há escolha? | [rpg-por-turnos](references/rpg-por-turnos.md) |
| Tático (Into the Breach, Fire Emblem, XCOM) | o tabuleiro mostra dois planos bons? | [tatico](references/tatico.md) |
| Cartas (Slay the Spire, Hearthstone) | a mesma mão tem duas jogadas defensáveis? | [cartas](references/cartas.md) |
| Tiro em primeira pessoa (Doom) | atirar na parede já é bom? o que tira da cobertura? | [tiro-fps](references/tiro-fps.md) |
| Sobrevivência e craft (Don't Starve, Valheim) | a primeira noite dá medo e um plano? | [sobrevivencia-e-craft](references/sobrevivencia-e-craft.md) |
| Fazenda e simulação (Stardew Valley) | ao dormir, já se sabe o que fazer amanhã? | [fazenda-e-simulacao](references/fazenda-e-simulacao.md) |
| Visual novel, aventura de texto | na primeira escolha, a pessoa para e pensa? | [visual-novel](references/visual-novel.md) |
| Hordas (Vampire Survivors) | o medo do começo vira poder no fim? | [survivors](references/survivors.md) |
| Luta (Street Fighter) | com um personagem só, a décima partida é diferente? | [luta](references/luta.md) |
| Party local (Mario Party, Overcooked) | quem olha entende em 10 s, e ri ao perder? | [party-local](references/party-local.md) |

**Sem ficha própria:** soulslike usa `combat-system` e `enemy-ai` para a luta, e o mapa de `plataforma-e-metroidvania`. Terror em primeira pessoa é `tiro-fps` com a percepção de `enemy-ai` no lugar da arma. Bullet hell é `survivors` ao contrário: quem enche a tela é o inimigo, e a lista de números é a de balas. Aponte e clique é `visual-novel` com itens que abrem lugares, conferidos por `progresso.mjs`.

## Misturar dois gêneros

Um gênero dá os **segundos** (o que a mão faz) e o outro dá as **horas** (por que continuar). Funciona quando cada um fica com um papel. Quando os dois disputam os segundos, são dois jogos pela metade.

| Mistura | Segundos | Horas | O que os dois dividem |
|---|---|---|---|
| Cartas com roguelike | cartas | roguelike | a recompensa da sala é uma carta: uma oferta só |
| Puzzle com RPG | puzzle | rpg-por-turnos | cada combinação de peças é uma habilidade da tabela |
| Sobrevivência com tower defense | sobrevivencia-e-craft | tower-defense | a noite é a onda, e a torre é uma receita |
| Fazenda com masmorra | a luta de `combat-system` | fazenda-e-simulacao | `virarDia`: a masmorra gasta a mesma energia da rega |
| Tático com roguelike | tatico | roguelike | a unidade ganha a melhoria, e a perda dela vale até o fim da partida |

1. **Faça primeiro a versão jogável de quem dá os segundos,** sozinha. Se ela não segura, a mistura não salva.
2. **Traga do outro só os dois primeiros sistemas da ordem dele.** O resto fica na lista do que não entra.
3. **Um relógio, uma moeda, um save.** Turno, dia ou partida: escolha um, e o outro gênero se encaixa nele. Dois relógios são dois jogos na mesma tela.
4. **Faça o teste da retirada.** Desligue o segundo gênero por uma sessão. Se ninguém sente falta, corte.

## Scripts

Os quatro rodam sem engine, com o JSON do seu jogo, e `--exemplo` imprime um para começar. Saem com código 1 quando há erro, e servem para o CI.

| Script | Para as fichas | O que acha |
|---|---|---|
| [scripts/progresso.mjs](scripts/progresso.mjs) | plataforma-e-metroidvania (só o metroidvania; a fase linear usa `fase.mjs`, de `level-design`), sobrevivencia-e-craft, puzzle | lugar de onde não se sai, item perdível, chave gasta na porta errada, receita impossível, fase que se resolve sem a ideia nova |
| [scripts/ondas.mjs](scripts/ondas.mjs) | tower-defense, survivors | onda que ninguém vence, curva fácil demais, torre que vence sozinha, trecho sem tensão, horda que se vence parado |
| [scripts/idle.mjs](scripts/idle.mjs) | idle | espera que vira muro, reinício que nunca compensa |
| [scripts/cartas.mjs](scripts/cartas.mjs) | cartas, roguelike, survivors | mão inicial morta, energia sem uso, combinação que quase nunca aparece |

```bash
node scripts/progresso.mjs --exemplo mundo > mundo.json
node scripts/progresso.mjs mundo.json
```

São modelos simples, para comparar versões antes de existir jogo. Depois dele, quem joga é o bot de `automated-playtest`, e quem mede a curva é `difficulty-balance`.

## Quando ir para outra skill

| Sinal | Vá para |
|---|---|
| "Quero fazer um jogo", sem dizer o que se faz nele | `game-brief`, e volte com o verbo |
| O gênero está claro, e a engine não | `engine-choice`, com a ficha aberta: horda e cartas pedem coisas diferentes |
| A pergunta teve "sim" de 3 em 5 pessoas | `vertical-slice`, para o plano até o lançamento |
| A pergunta teve "não" duas vezes | `core-loop`: mude uma regra, não acrescente sistema |

## Verifique

- O que foi feito cabe no recorte da ficha: conte salas, inimigos e telas contra a lista, e nada do que está em "Fora" existe no projeto.
- O script da ficha sai com código 0 (`echo $?`) com os números que o jogo carrega: o mesmo arquivo, ou um gerado dele a cada build. Cópia feita à mão envelhece.
- Uma partida inteira roda sem tela, com semente, e termina igual duas vezes.
- Alguém de fora respondeu à pergunta do protótipo jogando, sem você explicar.
- `node scripts/progresso.mjs --teste`, e o mesmo em `ondas.mjs`, `idle.mjs` e `cartas.mjs`: conferem as contas por outro caminho e plantam defeitos que cada um precisa achar.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs genre-recipes`.

## Armadilhas

- **Copiar o jogo citado.** Ele é a soma de anos. O que se copia é uma sensação, e o resto da lista dele vai para "Fora".
- **Abrir quatro fichas "para ter ideias".** Cada uma puxa sistemas, e o projeto vira a soma delas.
- **Ordem trocada porque uma parte é mais fácil.** Mapa, menu e inventário são os que o agente faz mais rápido, e quase nunca respondem à pergunta.
- **Passar no script e dar por pronto.** Ele diz que o jogo não está quebrado. Que é bom, só gente diz.
- **Número da ficha como lei.** O que foi medido vale para o exemplo do script; o que está como ponto de partida é para mudar jogando.

## Skills vizinhas

`game-brief` vem antes, quando falta o verbo. `core-loop` conserta o "não". `vertical-slice` planeja depois do "sim". `automated-playtest` e `difficulty-balance` medem o jogo de verdade. `turn-based-systems`, `inventory-items`, `dialogue-quests` e `game-ui` trazem os sistemas que mais se repetem nas fichas.
