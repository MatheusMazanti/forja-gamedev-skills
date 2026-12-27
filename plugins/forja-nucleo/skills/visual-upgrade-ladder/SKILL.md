---
name: visual-upgrade-ladder
description: Leva uma cena 3D de "cara de protótipo" a visual de jogo pronto em degraus, na ordem que evita retrabalho, com captura a cada passo. Use quando pedirem para "melhorar os gráficos", "deixar realista", "visual de jogo AAA", "modernizar o visual" ou quando a cena estiver com blocos e cores chapadas.
metadata:
  forja-origem: reel
  forja-fontes: turbo, hover, rally
  forja-verificacao: demo
---

# Visual upgrade ladder

Os três vídeos de corrida fazem a mesma coisa: sobem uma cena simples por uma sequência de técnicas, uma por vez, comparando. Reproduzimos o processo em [demo/demo.js](demo/demo.js), com código próprio e nenhum arquivo de imagem ou modelo. O resultado está em [demo/antes-depois.jpg](demo/antes-depois.jpg).

## Quando usar

- A jogabilidade já funciona e o visual ainda é de protótipo.
- Há muita coisa para melhorar e falta saber por onde começar.

**Não é esta skill:** um defeito específico (`name-the-technique`); o jogo ainda não é divertido em caixas cinza (`core-loop` primeiro: arte não conserta mecânica); jogo 2D (a ordem serve, as técnicas mudam).

## Peça assim

> Suba o visual de **[cena]** em degraus, com alvo de estilo **[corrida ao entardecer, realismo leve]** e orçamento de **[60 FPS em notebook com vídeo integrado]**. Fixe **[2]** câmeras de comparação. A cada degrau: aplique uma técnica, capture, compare, registre o custo e pare para eu ver. Se um degrau não melhorar a imagem ou estourar o orçamento, desfaça e siga. Não mexa na jogabilidade.

## A ordem

| # | Degrau | Skills | Por que aqui |
|---|---|---|---|
| 0 | Câmeras fixas, referência e orçamento | esta | sem comparação não há progresso |
| 1 | Forma e escala | `high-poly-hero`, `procedural-instancing` | luz não conserta silhueta |
| 2 | Superfície | `procedural-noise`, `normal-maps`, `pbr-textures` | dá à luz algo para revelar |
| 3 | Luz principal | `hdri-sky`, `soft-shadows` | maior salto da escada; mude a luz e quase tudo muda junto |
| 4 | Contato | `ambient-occlusion` | assenta os objetos |
| 5 | Brilho e reflexo | `roughness-maps`, `clear-coat`, `planar-reflections` | dependem do céu do degrau 3 |
| 6 | Ar | `volumetric-light` | separa os planos |
| 7 | Vida | `particles`, `subsurface-scattering`, `character-animation` | movimento e material especial |
| 8 | Câmera e pós | `emissive-bloom`, `motion-blur`, `tone-mapping`, `color-grading` | nessa ordem; antes disso, disfarçam problemas |

Os vídeos variam a ordem do meio para contar uma história. A regra que não muda: **forma, superfície, luz, reflexo, ar, pós**.

## Como fazer

1. **Escolha uma referência** e escreva em três frases o que ela tem: hora do dia, contraste, paleta.
2. **Fixe duas câmeras,** uma de jogo e uma de detalhe, com cena e semente congeladas. Sem isso, a comparação mente.
3. **Tire a captura 0.**
4. **Aplique um degrau** com os valores de partida da skill correspondente.
5. **Capture e compare lado a lado.** Pergunte: melhorou de longe? O jogador ainda lê a cena?
6. **Anote o custo:** chamadas, triângulos, texturas e tempo no aparelho alvo.
7. **Volte ao degrau 3 no fim.** Com tudo pronto, a luz sempre pede ajuste.
8. **Pare no estilo certo.** Nem todo jogo precisa dos oito.

## O que cada degrau mudou na demo

Diferença média da imagem em relação ao degrau anterior:

| Degrau | Mudança |
|---|---|
| Procedural noise | 4,5% |
| HDRI sky | cerca de 12% |
| Soft shadows | 0,8% |
| High-poly e clear coat | 1,4% |
| Roughness e reflexo | 2,2% |
| Névoa | 4,3% |
| Bloom e ACES | maior mudança do pós |
| Color grading | 4,4% |

O número mede quanto a imagem mudou, não quanto melhorou. A sombra muda pouco em pixels e muito em leitura: é ela que põe o carro no chão.

## Verifique

- Existe uma captura por degrau, da mesma câmera.
- Cada degrau se justifica sozinho: tire-o e a cena piora.
- Reduza a imagem final a 200 px de largura. O jogador, o caminho e o perigo ainda se destacam.
- O orçamento de quadro foi respeitado no aparelho alvo.

Demo: `node bancada/visual.mjs visual-upgrade-ladder`.

## Armadilhas

- **Começar pelo pós.** Bloom e grade em cena sem luz dão a cara de filtro que denuncia projeto amador.
- **Pular a comparação.** Depois de cinco mudanças, ninguém lembra como era.
- **Bloom com sol na tela** lava tudo. Na demo foi preciso limitar o brilho do disco solar e subir o threshold para 2,2.
- **Perder a leitura do jogo:** inimigo escuro em cena escura. A arte serve à jogabilidade.

## Skills vizinhas

`name-the-technique` para sintomas isolados. `performance-triage` quando o orçamento estoura. `visual-regression` guarda as capturas e avisa quando algo piora.
