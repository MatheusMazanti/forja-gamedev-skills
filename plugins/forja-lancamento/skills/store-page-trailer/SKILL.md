---
name: store-page-trailer
description: Prepara página de loja, capsule, capturas e trailer que mostram o jogo em segundos, com os tamanhos aceitos pela Steam. Use quando pedirem "página da Steam", "capsule", "trailer", "descrição da loja", "screenshots" ou quando muita gente visita e pouca gente adiciona à lista de desejos.
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento
---

# Store page and trailer

A pessoa decide pela miniatura, confirma nos primeiros 5 segundos do vídeo e talvez leia uma frase. A página responde a uma pergunta só: "o que eu vou ficar fazendo?". Logotipo animado e texto sobre mundo ancestral não respondem.

## Quando usar

- Há jogo suficiente para mostrar com honestidade.
- Muitas visitas e poucas listas de desejos.

**Não é esta skill:** prazos e envio (`steam-release`); melhorar o visual do jogo (`visual-upgrade-ladder`).

## Peça assim

> Escreva a página de **[jogo]** para **[Steam]**: descrição curta de até **[300]** caracteres com gênero, ação e diferencial na primeira frase; 5 capturas descritas, cada uma provando uma coisa; roteiro de trailer de **[45 s]** que começa jogando; e o pedido para o artista da capsule. Compare com **[3]** jogos do mesmo gênero e diga o que nos distingue. Nada que o jogo não faça.

## Como fazer

1. **Escreva a frase:** gênero + o que se faz + por que este. "Rali na neve em que cada batida muda como o carro anda."
2. **Desenhe a capsule para 120 pixels.** Um personagem ou objeto, título legível, um contraste forte. Contrate artista se puder: é a peça com maior retorno.
3. **Escolha capturas que provem coisas diferentes:** ação, variedade, momento bonito, sistema, interface. Sem texto por cima.
4. **Monte o trailer jogando:**

| Tempo | Mostre |
|---|---|
| 0 a 5 s | a ação que define o jogo, sem logotipo |
| 5 a 20 s | variação: lugares, inimigos, ferramentas |
| 20 a 35 s | o que surpreende |
| 35 a 45 s | pico, título, data, chamada para lista de desejos |

5. **Som próprio do jogo,** com a música marcando os cortes. Precisa funcionar também sem som.
6. **Etiquetas:** as que o jogador usaria para procurar, com as específicas primeiro.
7. **Troque uma coisa por vez** e compare duas semanas de números.

## Tamanhos da Steam

Da documentação do Steamworks, consultada por busca em 27/12/2026. Os tamanhos antigos deixaram de ser aceitos; confira antes de exportar.

| Peça | Pixels |
|---|---|
| Header capsule | 920 × 430 |
| Small capsule | 462 × 174 |
| Main capsule | 1232 × 706 |
| Vertical capsule | 748 × 896 |
| Library capsule | 600 × 900 |

A small capsule também aparece reduzida a 120 × 45. É nesse tamanho que o título precisa ser lido.

## Gravar no próprio jogo

Resolução fixa, 60 quadros, HUD opcional desligado, câmera de jogo de verdade. Com passo fixo e semente, dá para repetir a cena até ficar perfeita e gravar quadro a quadro (`fixed-timestep`).

## Verifique

- Reduza a capsule a 120 px e mostre entre 10 concorrentes por 2 segundos. Alguém lembra?
- Mostre só os 5 primeiros segundos do trailer: a pessoa sabe dizer o que se faz?
- Toda captura foi tirada do jogo atual.
- Leia a primeira frase em voz alta. Se servir para outro jogo, reescreva.

## Armadilhas

- **Trailer que começa com logotipo, tela preta e texto.**
- **Arte de IA na capsule:** precisa ser declarada na Steam e costuma gerar rejeição do público. Decida sabendo.
- **Lista de recursos** ("50 armas, 10 biomas") sem dizer por que importam.
- **Imagem conceitual como se fosse captura.** É enganoso e contra as regras.

## Skills vizinhas

`steam-release` marca os prazos. `color-grading` dá identidade. `asset-licensing` cobre música do trailer e declaração de IA.
