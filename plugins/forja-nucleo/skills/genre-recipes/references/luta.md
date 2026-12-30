# Luta

**A pergunta do protótipo:** com um personagem só, contra ele mesmo, dois amigos jogam dez partidas e a décima é diferente da primeira?

**O erro típico:** deixar a física e a animação decidirem o acerto. Em luta, tudo é número inteiro de quadros. A caixa que acerta vem de uma tabela por quadro, e a animação só acompanha. Com transição suave entre poses, o mesmo soco acerta em um quadro diferente a cada vez, e ninguém consegue aprender.

## O que o jogador sente quando funciona

Leitura: "ele sempre pula depois disso". A vitória é ter entendido a outra pessoa, e o golpe só assina embaixo.

## A primeira versão jogável

- 1 personagem contra ele mesmo, 1 cenário liso, 6 golpes, defesa em pé e agachada, agarrão, melhor de 3.
- Modo de treino com as caixas à vista, quadro a quadro. É a sua ferramenta, e já é uma função do jogo.
- **Fora:** segundo personagem, especiais em quantidade, barra de energia, história, online.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Passo fixo em quadros inteiros | gravar os botões e repetir dá a mesma luta | `fixed-timestep`, `game-architecture` |
| 2 | Memória de botões | meia-lua sai na hora, dos dois lados | `input-handling` |
| 3 | Tabela de golpes | `combate.py` não acusa nada | `combat-system` |
| 4 | Triângulo | golpe vence agarrão, agarrão vence defesa, defesa vence golpe | esta ficha |
| 5 | Treino com caixas | você acha um defeito nele no primeiro dia | `game-ui` |
| 6 | Peso | pausa igual para os dois, sem mudar quem se recupera antes | `game-feel` |
| 7 | Animação | encaixa nos quadros, nunca o contrário | `sprite-animation-2d`, `character-animation` |
| 8 | Online | volta 8 quadros e refaz dentro de um quadro só | `multiplayer-netcode` |

## Dados do jogo

```json
{ "id": "chute-baixo", "botao": "baixo+chute", "preparo": 6, "ativo": 3, "recuperacao": 14, "dano": 6, "altura": "baixo",
  "atordoa": { "acerto": 17, "defesa": 13 }, "empurra": 0.4,
  "caixas": [ { "de": 7, "ate": 9, "acerta": [0.4, 0.0, 0.9, 0.3] }, { "de": 1, "ate": 23, "recebe": [-0.3, 0.0, 0.5, 1.1] } ] }
```

O `combate.py` lê CSV, um golpe por linha. Gere-o desse JSON; `alcance` é o ponto mais longe das caixas que acertam:

```csv
nome,dano,preparo,ativo,recuperacao,atordoa,alcance
chute-baixo,6,6,3,14,17,0.9
```

- **Colete os acertos dos dois antes de aplicar qualquer um.** Quem é lido primeiro não pode ganhar o empate: golpes no mesmo quadro acertam os dois.
- **Comando guarda "frente" e "trás",** e não esquerda e direita. A conversão acontece no quadro em que o botão é lido, e o pulo por cima não estraga a meia-lua.
- **Esquerda e direita juntas** viram neutro. Sem regra, dá para andar defendendo.
- **O estado da luta se copia inteiro em um objeto.** É o que o online por rollback exige, e custa pouco se for assim desde o primeiro dia.

## Números de partida

- **Golpe rápido:** 4 a 6 quadros de preparo. **Golpe que se vê e se defende:** 20 ou mais (ponto de partida; a reação humana leva uns 15, como em `combat-system`).
- **Vantagem na defesa** = `atordoa na defesa − quadros ativos que sobram − recuperação`. No chute acima, acertando no primeiro quadro ativo: `13 − 2 − 14 = −3`. Golpe seguro fica de −3 a 0; o que fecha combate, abaixo de −10, para a defesa valer algo.
- **Combo perde força:** cada acerto vale 0,9 do anterior. Dez golpes de 10 dão 65, e não 100 (`10 × (1 − 0,9¹⁰) ÷ 0,1`).
- **Rollback:** 100 ms de ida e volta são 50 ms de ida, ou 3 quadros a refazer. Para aguentar 8 em um quadro de 16,7 ms, o passo da simulação custa até 1,8 ms.

## O que mata em projeto pequeno

- **Elenco.** Com 8 personagens são 36 confrontos a balancear (`8 × 9 ÷ 2`); com 3, são 6.
- **Sala online vazia.** Sem comunidade, o jogo é local e contra a máquina. Planeje assim.
- **Combo longo** antes do jogo neutro. Quem apanha 10 s sem jogar larga o controle.

## Teste sozinho

- Bots com um golpe só, contra um bot que mistura o triângulo, 1.000 lutas de lados trocados: nenhum deles passa de 50%.
- `combate.py`, de `combat-system`, não conhece defesa: gere um segundo CSV com `atordoa.defesa` no lugar de `atordoa.acerto` e rode de novo. O que ali "prende para sempre" é defesa da qual não se sai.
- Em `automated-playtest`: maior combo achado por um bot aleatório, em segundos, e estado idêntico depois de salvar e voltar em um quadro sorteado.
- `difficulty-balance` só entra no modo contra a máquina: mude o atraso de reação, e nunca o dano.
