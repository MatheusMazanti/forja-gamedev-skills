# RPG por turnos

**A pergunta do protótipo:** na terceira luta contra o mesmo inimigo, a pessoa ainda escolhe algo diferente de "atacar"?

**O erro típico:** balancear luta por luta. Em RPG a unidade é a **masmorra**: cada luta comum cobra vida e recurso, e a tensão está em chegar ao chefe com o que sobrou. Se tudo volta cheio entre as lutas, cada uma precisa ser difícil por si, e aí todas cansam.

## O que o jogador sente quando funciona

Planejamento com dívida: gastar a magia agora ou aguentar mais uma sala. E o alívio do ponto de save.

## A primeira versão jogável

- 3 heróis com função (bate, protege, enfraquece), 4 habilidades cada, 3 inimigos que pedem respostas diferentes e 1 chefe.
- Um corredor de 5 lutas seguidas sem cura entre elas, e o chefe. De 10 a 15 minutos.
- **Fora:** mapa, cidade, loja, equipamento, nível, história. O nível só entra quando a luta já é boa no nível 1.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Luta como dado, sem tela | uma luta inteira roda em milissegundos | `turn-based-systems` |
| 2 | Habilidades e estados | o golpe novo entra só com dados | `turn-based-systems` |
| 3 | Bot que luta | "só atacar" perde do chefe | `automated-playtest` |
| 4 | Menu de comando | a mesma ação repetida custa 1 toque | `game-ui` |
| 5 | Animação e números | a luta comum cabe em 60 s | `game-feel`, `sprite-animation-2d` |
| 6 | Corredor e save | o save não cura | `save-system` |
| 7 | Nível e equipamento | mudam a escolha, e não só o dano | `economy-progression`, `inventory-items` |
| 8 | Missões e conversa | cada missão leva a uma luta diferente | `dialogue-quests` |

## Dados do jogo

```json
{ "id": "veneno", "alvo": "um_inimigo", "custo": { "mana": 4 }, "prioridade": 0,
  "faz": [ { "tipo": "dano", "poder": 0.4, "atributo": "magia" }, { "tipo": "estado", "id": "envenenado", "turnos": 3 } ] }
```

- **Regra e animação não se misturam.** A regra resolve o turno e devolve a lista de fatos ("Ana perde 12", "o lobo cai"); a tela toca a lista. Dano aplicado no meio da animação some quando a pessoa acelera.
- **Dano por razão:** `poder × ataque × ataque ÷ (ataque + defesa)`. Com subtração, 3 pontos de defesa ora não fazem nada, ora zeram o golpe: de 20 contra 18 para 20 contra 20, o dano vai de 2 a 0. Pela razão, vai de 10,5 a 10.
- **`turnos` do estado baixa em um lugar só:** o fim da vez de quem o carrega. Metade no início e metade no fim dá veneno de 2 ou de 4 turnos, conforme quem é mais rápido.

## Números de partida

- **Luta comum:** 3 a 4 rodadas. Conta: 3 inimigos que caem com 4 ações pedem 12 ações; com 3 heróis, 4 rodadas.
- **Tempo:** 4 rodadas × 6 lutadores × 1,5 s de animação são até 36 s só de assistir. Com 2,5 s, um minuto inteiro. Tenha um botão de acelerar.
- **Cura:** precisa curar mais do que os inimigos tiram por rodada, ou nunca vale o turno; e custar recurso, ou a luta não se perde mais. Comece em 1,3 vez o dano da rodada, para 3 usos por masmorra (ponto de partida).
- **Encontros:** 5 a 6 entre dois pontos de descanso (ponto de partida).

## O que mata em projeto pequeno

- **História primeiro.** São 10 horas de texto apoiadas em uma luta que ninguém testou.
- **Subir de nível no lugar de escolher.** Se repetir lutas resolve o chefe, o chefe não pergunta nada.
- **Muitos atributos.** Quatro que se entendem valem mais que nove.

## Teste sozinho

- Três bots, 1.000 lutas cada, com semente: só ataca; gasta tudo logo; joga com a regra "cura abaixo de 40%, fraqueza se houver". O terceiro termina o corredor, e o primeiro cai antes ou no chefe.
- Anote vida e mana ao fim de cada luta: a linha precisa descer até o chefe. Se fica reta, a luta comum não cobra nada.
- `dominancia.py`, de `core-loop`, aponta a habilidade que nunca é a melhor. O corredor de lutas é com a `difficulty-balance`: `sequencia.py corrida.json` antes de existir jogo, e `sequencia.py --medido medido.json` com a vida que os seus três bots tinham no fim de cada luta.
