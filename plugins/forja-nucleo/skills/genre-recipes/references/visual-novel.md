# Visual novel

**A pergunta do protótipo:** na primeira escolha, a pessoa para e pensa?

**O erro típico:** montar cenas soltas com botões e só depois lembrar do que quem lê o gênero espera: voltar uma fala, pular o que já leu, rever o histórico, salvar em qualquer ponto. Os quatro dependem da mesma coisa: o jogo inteiro caber em `{ fala, marcas }`. Depois de 30 cenas prontas, isso é reescrever.

## O que o jogador sente quando funciona

Cumplicidade: a personagem lembra de algo dito há uma hora, e ela percebe que estava sendo ouvida.

## A primeira versão jogável

- 1 cena de 10 minutos (umas 2.000 palavras), 2 personagens com 3 expressões, 2 fundos, 1 escolha que muda uma cena depois e volta ao tronco.
- Voltar, pular e salvar já funcionam.
- **Fora:** rotas, finais, ilustrações de destaque, voz, minijogo, tela de título animada.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Roteiro como dado | a pessoa que escreve não abre o código | `dialogue-quests`, `narrative-design` |
| 2 | Voltar, pular, histórico, salvar | os quatro usam o mesmo estado | `save-system`, esta ficha |
| 3 | Caixa de texto | 3 linhas, com a letra grande ligada | `game-ui`, `accessibility` |
| 4 | Personagens e fundos | trocar expressão é uma palavra no roteiro | `sprite-animation-2d` |
| 5 | Música e silêncio | a troca não corta no meio do compasso | `adaptive-music`, `sound-mix` |
| 6 | Idiomas | todo texto tem chave desde a primeira cena | `localization` |
| 7 | Classificação e loja | tema adulto decidido antes da arte | `age-rating-compliance`, `store-page-trailer` |

Se o jogo é só isto, uma ferramenta própria do gênero, como o Ren'Py, já traz voltar, pular, histórico e save. Compare em `engine-choice` antes de escrever o seu.

## Dados do jogo

É o formato de `dialogo.py` e de `dialogue-quests`; `rosto`, `fundo` e `musica` são campos a mais:

```json
{ "inicio": "cafe-01", "nos": {
  "cafe-01": { "quem": "Lia", "rosto": "cansada", "musica": "chuva", "texto": "Você demorou.", "opcoes": [
    { "texto": "O ônibus quebrou.", "marca": "mentiu", "vai": "cafe-02" }, { "texto": "Eu quase não vim.", "vai": "cafe-03" } ] },
  "cafe-02": { "quem": "Lia", "rosto": "séria", "texto": "Sei.", "vai": "fim" },
  "cafe-03": { "quem": "Lia", "rosto": "surpresa", "texto": "E por que veio?", "vai": "fim" } } }
```

- **O save guarda o nome da fala (`cafe-01`), nunca o número da linha.** Uma vírgula nova no capítulo 1 desloca os saves de todo mundo.
- **Rosto, fundo e música atuais saem do roteiro,** refazendo do começo da cena até a fala sem mostrar. É isso que deixa carregar e voltar sem guardar foto da tela.
- **"Já li" é por nome da fala e vale para todas as partidas,** em um arquivo separado do save. É ele que faz o pular ser seguro na segunda rota.
- **Voltar desfaz a marca.** Guarde `{ fala, marcas }` a cada fala, em uma pilha de umas 200.

## Números de partida

- **Leitura:** 200 palavras por minuto (ponto de partida). Uma hora são 12.000 palavras.
- **O preço das rotas:** tronco de 1 h mais 3 rotas de 1 h são 48.000 palavras escritas para quem lê 24.000. Uma escolha que volta ao tronco em 5 minutos custa mil.
- **Arte:** 5 personagens com 4 expressões são 20 desenhos; uma roupa a mais, 40. Fundos: um para cada 5 a 10 minutos (ponto de partida).
- **Texto na tela:** 40 letras por segundo, e um toque completa a fala (ponto de partida). Fala de até 120 letras.

## O que mata em projeto pequeno

- **Três rotas antes de uma cena boa.** A pessoa larga no tronco e nunca vê a rota.
- **Texto de IA sem corte.** Este gênero é só texto: o que passa em um RPG aqui é o jogo inteiro. Os limites estão em `narrative-design`.
- **Escolha que não volta.** Marca que ninguém cita depois é botão falso.

## Teste sozinho

- `dialogo.py`, de `narrative-design`, acha beco, fala inalcançável, marca que ninguém lê e escolha falsa.
- Um bot em `automated-playtest` percorre todas as combinações de escolha com o texto acelerado, até cada final. `conferir`: o rosto, o fundo e a música citados existem, e nenhuma fala passa de 3 linhas no idioma mais comprido.
- Em 20 falas sorteadas: salve, carregue, volte 5 e avance 5. A tela tem de ser a mesma.
- `difficulty-balance` não se aplica. O que mede é gente lendo: `human-playtest`, anotando onde ela pula sem ler.
