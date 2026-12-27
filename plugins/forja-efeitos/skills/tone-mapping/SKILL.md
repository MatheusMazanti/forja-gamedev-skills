---
name: tone-mapping
description: Comprime a luz HDR para caber na tela sem estourar céu, sol e fogo, escolhendo entre ACES, AgX e Neutral e acertando a exposição. Use quando o céu fica branco chapado, as cores estouram, a imagem está lavada ou escura demais, ou quando pedirem "tone mapping", "ACES", "exposição", "HDR" ou "visual de filme".
metadata:
  forja-origem: reel
  forja-fontes: turbo
  forja-verificacao: demo, godot
---

# Tone mapping

A cena calculada vai de 0,01 na sombra a 300 no sol; a tela vai de 0 a 1. Sem uma curva, tudo que passa de 1 vira branco ou uma cor primária chapada. O tone mapping decide como esse excesso se dobra para dentro. Ele equilibra bloom, sol e emissivo, e por isso vem no fim da lista dos vídeos.

## Quando usar

- Há áreas brancas ou amarelas sem detalhe.
- Você acabou de ligar céu HDR, emissivo forte ou bloom.

**Não é esta skill:** quer mudar o clima da cor (`color-grading`, depois desta); a cena está escura porque faltam luzes (`hdri-sky`).

## Peça assim

> Configure o tone mapping de **[projeto]** com **[AgX]** e exposição calibrada para que um cinza de 18% iluminado pelo sol apareça perto de **[46%]** na tela. Aplique uma única vez, depois do bloom e antes do sRGB. HUD fora do tone mapping. Mostre a mesma cena com ACES, AgX e Neutral e a porcentagem de pixels com algum canal no máximo.

## Como fazer

1. **Confirme que o render é HDR** até este ponto. A curva não recupera o que o buffer de 8 bits já cortou.
2. **Escolha a curva pelo jogo**, não pela moda:

| Curva | Comportamento | Boa para | Medido na demo: canal no máximo / saturação |
|---|---|---|---|
| Sem curva | corta em 1,0 | pixel art, UI | 47,9% / – |
| ACES | contraste alto; luz forte muda de matiz | ação, cinema | 3,2% / 0,246 |
| AgX | suave, cor forte vai para o branco sem virar neon | luz natural, realismo | 1,3% / 0,220 |
| Neutral | preserva a cor base | estilizado, produto, marca | 4,1% / 0,413 |

3. **Calibre a exposição** com uma esfera cinza de 18% na luz principal. Trocar de curva pede nova exposição: comparar com o mesmo número é injusto.
4. **Aplique uma vez só.** Renderer e composer ligados juntos aplicam duas.
5. **Deixe a interface de fora.** Texto branco com tone mapping vira cinza.

Os vídeos recomendam ACES. É uma escolha válida para corrida ao pôr do sol, mas não um padrão universal: azul puxa para o roxo e laranja forte para o amarelo. Para cor de marca ou visual estilizado, comece por Neutral ou AgX.

## Código

### Three.js (testado na demo)

```js
renderer.toneMapping = THREE.ACESFilmicToneMapping; // ou AgXToneMapping, NeutralToneMapping
renderer.toneMappingExposure = 0.8;
```

Direto na tela, cada material aplica a curva. Com `EffectComposer`, a curva só entra no `OutputPass`; sem ele, a imagem sai escura e crua. Para excluir um material, use `material.toneMapped = false`.

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
env.tonemap_mode = Environment.TONE_MAPPER_AGX
env.tonemap_exposure = 1.0
env.tonemap_agx_white = 16.29   # brilho que vira branco
env.tonemap_agx_contrast = 1.25
```

O Godot não tem a curva Neutral. A interface em `CanvasLayer` já fica fora do tone mapping do 3D.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity URP:** *Tonemapping* no *Volume*, com *Neutral* ou *ACES*; exige HDR no *URP Asset*.
- **Unreal:** a curva filmic já vem ligada. Ajuste a exposição em *Post Process Volume → Exposure*; em jogo, limite o alcance da exposição automática.

## Verifique

- Conte os pixels com algum canal em 254 ou mais. Acima de 5% fora do disco do sol, há perda de detalhe.
- Olhe as chamas: o miolo é claro, mas a borda ainda tem cor.
- Fotografe a esfera de 18% de cinza. Ela deve aparecer como cinza médio.

Demo: `node bancada/visual.mjs tone-mapping` imprime a tabela acima.

## Armadilhas

- **Imagem lavada:** curva aplicada duas vezes, ou sRGB convertido duas vezes.
- **Preto acinzentado no AgX:** é o normal da curva. Devolva contraste no `color-grading`.
- **Textura de céu LDR** passa pela curva e escurece. Marque `toneMapped = false` ou use céu HDR.

## Skills vizinhas

`emissive-bloom` vem antes na cadeia. `color-grading` vem depois. `hdri-sky` é o que torna esta skill obrigatória.
